#!/usr/bin/env python3
"""
Tiny Worlds — Orbital Drift
Original deep-space ambient theme, synthesised 100% programmatically (numpy/scipy + ffmpeg).
Royalty-free: no samples, no external material.

Outputs (in this folder):
  tiny-worlds-space-theme.mp3            full track  (~2:15, 48 kHz stereo, 192 kbps, ~-14 LUFS)
  tiny-worlds-space-loop.mp3             64 s seamless loop (128 kbps, ~-16 LUFS, web friendly)
  tiny-worlds-space-loop.ogg             same loop in Vorbis (gapless in browsers)
  tiny-worlds-space-deep-bass.mp3        Deep Bass full track (~2:15, 192 kbps, ~-14 LUFS)
  tiny-worlds-space-deep-bass-loop.mp3   Deep Bass 64 s seamless loop (128 kbps, ~-16 LUFS)
  tiny-worlds-space-deep-bass-loop.ogg   Deep Bass loop in Vorbis

Tweak the knobs in CONFIG (or use CLI flags):
  python3 generate_space_theme.py --bpm 60 --transpose 0 --seed 7 [--only theme|loop] [--deep-bass]
  --bpm        tempo. Chord = 8 beats. loop length = 8 chords. bpm 60 -> 64 s loop
  --transpose  semitones (e.g. -2 = C minor, +2 = E minor)
  --seed       changes the random bell sparkle patterns
  --wet        reverb amount (default 1.0)
  --deep-bass  darker, gravitational variant: Moog-style sub an octave lower,
               36–80 Hz sub-harmonic swells, warmer 100–250 Hz body,
               darker pads, sparse chimes so the bass is the hero

Chords: Dm | Bbmaj7 | F | C | Dm | Bbmaj7 | Asus4 | A  (-> back to Dm)

Loop trick: every oscillator frequency is quantised to a multiple of 1/P Hz, every LFO / noise
table is periodic in P, and the loop is rendered after a 16 s warm-up, so the reverb/delay
tails of the previous pass are already in the audio. The end of the file therefore flows into
its start with no crossfade needed (the verify step measures this).
"""
import argparse, os, re, subprocess, sys
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))

CONFIG = dict(bpm=60.0, transpose=0, seed=7, wet=1.0, warm=16.0)

# ------------------------------------------------------------------ music data
PAD = {  # midi voicings
    'Dm':     [50, 57, 62, 65, 69],
    'Dm2':    [50, 57, 62, 64, 65, 69],      # add9
    'Dmend':  [50, 57, 62, 64, 65, 69],
    'Bbmaj7': [46, 53, 58, 62, 65, 69],
    'F':      [53, 60, 65, 69, 72],
    'C':      [48, 55, 60, 64, 67, 74],      # add9
    'Asus4':  [45, 52, 57, 62, 64],
    'A':      [45, 52, 57, 61, 64],
}
BASS = {'Dmend': 38, 'Dm': 38, 'Dm2': 38, 'Bbmaj7': 34, 'F': 41, 'C': 36, 'Asus4': 33, 'A': 33}
MELODY = {  # (beat, midi) — struck glass-bell motif, 8 beats per chord
    'Dm':     [(0, 69), (3, 74), (5, 77)],
    'Dm2':    [(0, 77), (3, 81), (5, 79)],
    'Bbmaj7': [(0, 77), (3, 74), (5, 76)],
    'F':      [(0, 72), (3, 77), (5, 81)],
    'C':      [(0, 76), (3, 79), (5, 74)],
    'Asus4':  [(0, 76), (3, 74), (5, 69)],
    'A':      [(0, 73), (3, 76), (5, 81)],
    'Dmend':  [(0, 74)],
}
LOOP_SEQ = ['Dm', 'Bbmaj7', 'F', 'C', 'Dm2', 'Bbmaj7', 'Asus4', 'A']
FULL_SEQ = ['Dm', 'Bbmaj7', 'Dm', 'Bbmaj7',
            'Dm', 'Bbmaj7', 'F', 'C',
            'Dm2', 'Bbmaj7', 'F', 'C',
            'Dm', 'Bbmaj7', 'Asus4', 'Dmend']
# per-chord layer levels for the full track: pad, bass, bell density, melody, wind, brightness
FULL_LV = [
    (.80, .50, .00, 0, .70, .8), (.90, .70, .00, 0, .60, .85), (1.0, .80, .12, 0, .50, .9), (1.0, .90, .20, 0, .50, .95),
    (1.0, 1.0, .30, 1, .40, 1.0), (1.0, 1.0, .35, 1, .40, 1.0), (1.0, 1.0, .35, 1, .40, 1.05), (1.0, 1.0, .35, 1, .45, 1.05),
    (1.1, 1.0, .50, 1, .35, 1.25), (1.1, 1.0, .55, 1, .35, 1.3), (1.1, 1.0, .55, 1, .35, 1.3), (1.1, 1.0, .50, 1, .45, 1.2),
    (1.0, .9, .35, 1, .50, 1.0), (1.0, .9, .30, 1, .55, .95), (.9, .8, .25, 1, .60, .85), (.8, .7, .08, 1, .75, .7)]
LOOP_LV = (1.0, 1.0, .38, 1, .55, 1.0)

# Deep Bass: bass-forward, darker pads, sparse chimes, lingering wind
DEEP_FULL_LV = [
    (.70, .85, .00, 0, .55, .55), (.80, 1.00, .00, 0, .50, .55), (.85, 1.10, .04, 0, .45, .60), (.90, 1.20, .06, 0, .45, .62),
    (.95, 1.30, .10, 1, .40, .65), (1.00, 1.35, .10, 1, .40, .68), (1.00, 1.40, .12, 1, .38, .70), (1.00, 1.40, .12, 1, .40, .70),
    (1.05, 1.50, .16, 1, .35, .78), (1.05, 1.50, .16, 1, .35, .80), (1.05, 1.45, .14, 1, .38, .78), (1.00, 1.40, .12, 1, .42, .72),
    (.95, 1.25, .10, 1, .48, .65), (.90, 1.15, .08, 1, .52, .60), (.85, 1.00, .06, 1, .55, .55), (.75, .85, .04, 1, .60, .48)]
DEEP_LOOP_LV = (1.00, 1.35, .12, 1, .48, .68)

def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)

# ------------------------------------------------------------------ DSP helpers
def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)

def blep_saw(phase, dt):
    y = 2 * phase - 1
    t = phase / dt
    y -= np.where(phase < dt, 2 * t - t * t - 1, 0.0)
    t2 = (phase - 1) / dt
    y -= np.where(phase > 1 - dt, t2 * t2 + 2 * t2 + 1, 0.0)
    return y

def tv_biquad(x, fc_blocks, Q, kind='lp', block=256, zi=None):
    """time-varying RBJ biquad, fc given per block"""
    out = np.empty_like(x)
    zi = np.zeros(2)
    n = len(x)
    for bi, s in enumerate(range(0, n, block)):
        fc = min(fc_blocks[min(bi, len(fc_blocks) - 1)], 0.45 * SR)
        w0 = 2 * np.pi * fc / SR; c = np.cos(w0); a = np.sin(w0) / (2 * Q)
        if kind == 'lp': b = np.array([(1 - c) / 2, 1 - c, (1 - c) / 2])
        else:            b = np.array([a, 0, -a])
        aa = np.array([1 + a, -2 * c, 1 - a])
        y, zi = signal.lfilter(b / aa[0], aa / aa[0], x[s:s + block], zi=zi)
        out[s:s + block] = y
    return out

def make_ir(rng, length=9.5, rt60=(12, 11, 9.5, 8, 6, 4.2, 2.8, 1.6), pre=0.03):
    n = int(length * SR)
    edges = [100, 200, 400, 800, 1600, 3200, 6400]
    t = np.arange(n) / SR
    irs = []
    for ch in range(2):
        noise = rng.standard_normal(n)
        bands = []
        sos = signal.butter(4, edges[0], 'lp', fs=SR, output='sos'); bands.append(signal.sosfilt(sos, noise))
        for lo, hi in zip(edges[:-1], edges[1:]):
            sos = signal.butter(4, [lo, hi], 'bp', fs=SR, output='sos'); bands.append(signal.sosfilt(sos, noise))
        sos = signal.butter(4, edges[-1], 'hp', fs=SR, output='sos'); bands.append(signal.sosfilt(sos, noise))
        ir = sum(b * np.exp(-6.9078 * t / r) for b, r in zip(bands, rt60))
        ir *= smooth(t / 0.08)                        # soft onset (no hard front)
        ir = np.concatenate([np.zeros(int(pre * SR)), ir])[:n]
        sos = signal.butter(2, 90, 'hp', fs=SR, output='sos'); ir = signal.sosfilt(sos, ir)  # no mud
        irs.append(ir)
    ir = np.stack(irs, 1)
    ir /= np.sqrt((ir ** 2).sum(0, keepdims=True))
    return ir

def reverb(x, ir):
    out = np.empty_like(x)
    for ch in range(2):
        out[:, ch] = signal.oaconvolve(x[:, ch], ir[:, ch])[:len(x)]
    return out

def pingpong(x, d, fb=0.5, damp=3500):
    """stereo ping-pong delay (wet only): input echoes first on the left, then bounces R/L."""
    n = len(x); y = np.zeros_like(x)
    b, a = signal.butter(1, damp, 'lp', fs=SR)
    zi = np.zeros((1, 2))
    mono = x.mean(1)
    for s in range(d, n, d):
        e = min(s + d, n); L = e - s
        blk = fb * y[s - d:e - d][:, ::-1]
        blk[:, 0] += mono[s - d:e - d]
        blk, zi = signal.lfilter(b, a, blk, axis=0, zi=zi)
        y[s:e] = blk
    return y

# ------------------------------------------------------------------ voices
class Engine:
    def __init__(self, seq, levels, t0, t1, period=None, transpose=0, seed=7, bpm=60.0, deep=False):
        self.seq, self.levels, self.t0, self.t1 = seq, levels, t0, t1
        self.period, self.tr, self.seed, self.deep = period, transpose, seed, deep
        self.beat = 60.0 / bpm
        self.clen = 8 * self.beat
        self.n = int(round((t1 - t0) * SR))
        self.t = t0 + np.arange(self.n) / SR
        # absolute chord events over the render window (periodic indexing for loops)
        k0 = int(np.floor(t0 / self.clen)) - 2
        k1 = int(np.ceil(t1 / self.clen)) + 1
        self.events = []
        for k in range(k0, k1):
            if period:       idx = k % len(seq)
            else:
                if k < 0 or k >= len(seq): continue
                idx = k
            lv = levels[idx] if isinstance(levels, list) else levels
            self.events.append(dict(k=k, idx=idx, ts=k * self.clen, name=seq[idx], lv=lv))
        self.cent = np.array([e['ts'] + self.clen / 2 for e in self.events])
        self.LP = period if period else self.clen * 8

    def q(self, f):  # periodic phase quantisation
        if self.period: return np.round(f * self.period) / self.period
        return f

    def lvl(self, col):
        v = np.array([e['lv'][col] for e in self.events], float)
        return np.interp(self.t, self.cent, v)

    def add(self, buf, t_start, sig, gl, gr):
        i0 = int(round((t_start - self.t0) * SR)); i1 = i0 + len(sig)
        a, b = max(i0, 0), min(i1, self.n)
        if b <= a: return
        s = sig[a - i0:b - i0]
        buf[a:b, 0] += s * gl; buf[a:b, 1] += s * gr

    @staticmethod
    def pan(p): th = (p + 1) * np.pi / 4; return np.cos(th), np.sin(th)

    # ---- warm analog pads: detuned saw + triangle -> slow resonant low-pass
    def pad(self):
        buf = np.zeros((self.n, 2)); C = self.clen
        dets = [-11, -4, 5, 12]; pans = [-.8, -.3, .3, .8]
        for e in self.events:
            lvp = e['lv'][0]
            for mi, m in enumerate(PAD[e['name']]):
                m += self.tr
                a0, a1 = e['ts'] - 1.8, e['ts'] + 1.8          # attack window
                r0, r1 = e['ts'] + C - 1.8, e['ts'] + C + 2.2  # release window
                ts = a0; te = r1
                tl = ts + np.arange(int((te - ts) * SR)) / SR
                env = smooth((tl - a0) / (a1 - a0)) * (1 - smooth((tl - r0) / (r1 - r0)))
                env = np.sin(env * np.pi / 2) if True else env
                w = 1.0 / (1 + 0.12 * mi) * lvp
                for vi, dc in enumerate(dets):
                    f = self.q(mtof(m) * 2 ** (dc / 1200))
                    ph = (f * tl) % 1.0
                    if vi % 2 == 0: s = blep_saw(ph, f / SR)
                    else:           s = 4 * np.abs(ph - 0.5) - 1
                    gl, gr = self.pan(pans[vi] * (1 if mi % 2 == 0 else -1))
                    self.add(buf, ts, (s * env * w * 0.06).astype(np.float64), gl, gr)
        # slow resonant low-pass sweep (periodic LFOs)
        nb = int(np.ceil(self.n / 256)); tb = self.t[::256][:nb]
        bright = self.lvl(5)[::256][:nb]
        if self.deep:
            # darker, slower resonant sweep — more mid-body, less air
            fc = 280 * 2 ** (0.40 * np.sin(2 * np.pi * tb / (self.LP / 2)) + 0.25 * np.sin(2 * np.pi * tb / self.LP + 1.0)) * (0.85 + 0.35 * bright)
            Q = 1.15
        else:
            fc = 700 * 2 ** (0.55 * np.sin(2 * np.pi * tb / (self.LP / 2)) + 0.35 * np.sin(2 * np.pi * tb / self.LP + 1.0)) * bright
            Q = 1.6
        out = np.stack([tv_biquad(buf[:, c], fc * (1 + .03 * c), Q) for c in range(2)], 1)
        return out

    # ---- deep sub-bass pedal tones (Deep Bass: Moog-style sub an octave lower + swells)
    def bass(self):
        buf = np.zeros((self.n, 2)); C = self.clen
        for e in self.events:
            m = BASS[e['name']] + self.tr
            a0, a1 = e['ts'] - 1.5, e['ts'] + 1.5; r0, r1 = e['ts'] + C - 1.5, e['ts'] + C + 2.0
            tl = a0 + np.arange(int((r1 - a0) * SR)) / SR
            env = smooth((tl - a0) / (a1 - a0)) * (1 - smooth((tl - r0) / (r1 - r0)))
            f = self.q(mtof(m))
            breath = 1 + 0.08 * np.sin(2 * np.pi * self.q(4 / self.LP) * tl)
            if self.deep:
                f_sub = self.q(f * 0.5)                          # one octave down (D1 ~36.7 Hz)
                # slow 4-cycle swell over the loop / 8-chord phrase (~36–80 Hz body)
                pulse = 0.72 + 0.28 * np.sin(2 * np.pi * self.q(4 / self.LP) * tl - 0.4)
                # Moog-ish sub: fundamental + soft 2nd + just a hint of 3rd, gently saturated
                s = (1.00 * np.sin(2 * np.pi * f_sub * tl)
                     + 0.42 * np.sin(2 * np.pi * f * tl + 0.15)
                     + 0.10 * np.sin(2 * np.pi * self.q(1.5 * f) * tl + 0.7)
                     + 0.06 * np.sin(2 * np.pi * self.q(3 * f_sub) * tl + 1.1))
                s = np.tanh(1.15 * s) * env * pulse * 0.36 * e["lv"][1]
            else:
                s = np.sin(2 * np.pi * f * tl) + 0.25 * np.sin(2 * np.pi * self.q(2 * f) * tl + 0.7)
                s = np.tanh(1.3 * s) * env * breath * 0.19 * e["lv"][1]
            self.add(buf, a0, s, .707, .707)
        if self.deep:
            # warm 100–250 Hz body (kept dry, not sent into the long reverb)
            mid = self._lowmid_warmth(buf)
            buf = buf + mid
            # gentle periodic sub-harmonic swell layer around 36–80 Hz
            buf = buf + self._sub_swell()
        return buf

    def _lowmid_warmth(self, buf):
        """Rich low-mid body (100–250 Hz) derived from the bass bus, slightly delayed for width."""
        mono = buf.mean(1)
        sos = signal.butter(2, [95, 260], 'bp', fs=SR, output='sos')
        body = signal.sosfilt(sos, mono)
        # tiny mid-side width that stays periodic (fixed sample delay << period)
        d = 48  # 1 ms
        L = body.copy(); R = body.copy()
        R[d:] = 0.92 * body[d:] + 0.08 * body[:-d]
        L[d:] = 0.92 * body[d:] - 0.08 * body[:-d]
        return 0.55 * np.stack([L, R], 1)

    def _sub_swell(self):
        """Hypnotic 36–80 Hz sub-harmonic swell, phase-locked to the loop period."""
        f_lo = self.q(36.708)   # D1
        f_hi = self.q(55.000)   # slightly below A1, stays in the 36–80 window
        t = self.t
        env = 0.55 + 0.45 * np.sin(2 * np.pi * self.q(2 / self.LP) * t - 0.8)
        env = np.clip(env, 0.08, 1.0) ** 1.35
        # slow 2-cycle morph between D1 and a fifth, always inside 36–80 Hz
        morph = 0.5 + 0.5 * np.sin(2 * np.pi * self.q(1 / self.LP) * t)
        # two locked sines mixed rather than a chirp, so the loop stays click-free
        s = ((1 - morph) * np.sin(2 * np.pi * f_lo * t)
             + 0.55 * morph * np.sin(2 * np.pi * f_hi * t + 0.3)
             + 0.18 * np.sin(2 * np.pi * self.q(73.416) * t + 1.0))  # D2 harmonic
        # very soft even-order warmth
        s = np.tanh(1.05 * s) * env * 0.16
        return np.stack([s, s], 1)

    # ---- bell / glass partial stack
    def bell(self, buf, t_start, m, vel, pan, dur=7.0, bright=1.0):
        f0 = mtof(m + self.tr)
        n = int(dur * SR); tl = np.arange(n) / SR
        ratios = [1.0, 2.0, 3.0, 4.16, 5.43]; amps = [1.0, .45, .22, .12, .06]; dec = [5.5, 3.6, 2.4, 1.6, 1.0]
        s = np.zeros(n)
        absn = t_start + tl
        for r, a, d in zip(ratios, amps, dec):
            f = f0 * r
            if f > 15000: continue
            e = np.exp(-tl / d)
            s += a * (bright if r > 1 else 1) * e * (np.sin(2 * np.pi * f * tl) + 0.5 * np.sin(2 * np.pi * f * 1.0035 * tl + 1.1))
        s *= smooth(tl / 0.012) * vel * 0.065
        gl, gr = self.pan(pan)
        self.add(buf, t_start, s, gl, gr)

    def bells(self):
        arp = np.zeros((self.n, 2)); mel = np.zeros((self.n, 2))
        for e in self.events:
            rng = np.random.default_rng(self.seed * 1000 + (e['idx'] if self.period else e['k']))
            dens, melon = e['lv'][2], e['lv'][3]
            pool = []
            for m in PAD[e['name']] + [BASS[e['name']] + 12]:
                base = m % 12
                for mm in range(base + 72, base + 108, 12):
                    if 74 <= mm <= 98: pool.append(mm)
            pool = sorted(set(pool)); idx = int(rng.integers(len(pool)))
            for step in range(16):
                t = e['ts'] + step * self.beat * 0.5
                idx = (idx + int(rng.choice([1, 2, -1, 3, 1]))) % len(pool)
                r = rng.random(); vel = 0.35 + 0.65 * rng.random(); pan = float(rng.uniform(-.9, .9))
                if r < dens:
                    br = 0.45 if self.deep else 0.8
                    self.bell(arp, t, pool[idx], vel * (0.55 if self.deep else 1.0), pan, dur=7.0, bright=br)
            if melon:
                for beat, m in MELODY[e['name']]:
                    t = e['ts'] + beat * self.beat
                    if self.deep:
                        # sparser, darker motif: one chime per chord + a quiet lower partial
                        if beat == 0 or (beat == 5 and e['idx'] % 2 == 0):
                            self.bell(mel, t, m, 1.35, 0.0 + 0.2 * np.sin(beat), dur=10.0, bright=0.28)
                            self.bell(mel, t, m - 12, 0.55, -0.25, dur=10.0, bright=0.12)
                    else:
                        self.bell(mel, t, m, 2.4, 0.0 + 0.25 * np.sin(beat), dur=9.0, bright=0.5)
                        self.bell(mel, t, m - 12, 0.8, -0.3, dur=9.0, bright=0.2)
        return arp, mel

    # ---- solar wind / cosmic breath
    def wind(self):
        P = int(round((self.period if self.period else (self.t1 - self.t0)) * SR))
        chans = []
        for c in range(2):
            noise = np.random.default_rng(self.seed + 500 + c).standard_normal(P)
            idx = (np.round(self.t0 * SR).astype(np.int64) + np.arange(self.n)) % P
            chans.append(noise[idx])
        nb = int(np.ceil(self.n / 256)); tb = self.t[::256][:nb]
        if self.deep:
            fcA = 280 * 2 ** (1.1 * np.sin(2 * np.pi * tb / (self.LP / 2) + 0.5) + 0.5 * np.sin(2 * np.pi * tb * 3 / self.LP))
        else:
            fcA = 500 * 2 ** (1.5 * np.sin(2 * np.pi * tb / (self.LP / 2) + 0.5) + 0.7 * np.sin(2 * np.pi * tb * 3 / self.LP))
        out = np.stack([tv_biquad(tv_biquad(ch, fcA * (1 + 0.15 * i), 2.5, 'bp'), fcA * (1 - .1 * i), 2.5, 'bp') for i, ch in enumerate(chans)], 1)
        w = self.lvl(4)
        swell = 0.45 + 0.35 * np.sin(2 * np.pi * self.t / (self.LP / 4)) + 0.2 * np.sin(2 * np.pi * self.t * 3 / self.LP + 2)
        swell = np.clip(swell, 0.05, 1.0) ** 1.5
        gain = 2.2 if self.deep else 3.0
        return out * (swell * w * 0.55)[:, None] * gain

def render(kind, cfg, extra=0.0):
    rng = np.random.default_rng(cfg['seed'])
    beat = 60.0 / cfg['bpm']; clen = 8 * beat
    deep = bool(cfg.get('deep'))
    if kind == 'loop':
        P = clen * len(LOOP_SEQ)
        lv = DEEP_LOOP_LV if deep else LOOP_LV
        eng = Engine(LOOP_SEQ, lv, -cfg['warm'], P + extra, period=P, transpose=cfg['transpose'], seed=cfg['seed'], bpm=cfg['bpm'], deep=deep)
    else:
        dur = 135.0
        lv = DEEP_FULL_LV if deep else FULL_LV
        eng = Engine(FULL_SEQ, lv, 0.0, dur, period=None, transpose=cfg['transpose'], seed=cfg['seed'], bpm=cfg['bpm'], deep=deep)
    tag = ('deep-' if deep else '') + kind
    print(f'[{tag}] pad...', flush=True);   pad = eng.pad()
    print(f'[{tag}] bass...', flush=True);  bass = eng.bass()
    print(f'[{tag}] bells...', flush=True); arp, mel = eng.bells()
    print(f'[{tag}] wind...', flush=True);  wind = eng.wind()
    d = int(round(0.75 * beat * SR))
    print(f'[{tag}] delay + reverb...', flush=True)
    bellbus = arp + mel
    echo = pingpong(bellbus, d, fb=0.42 if deep else 0.5, damp=2200 if deep else 3500)
    ir = make_ir(np.random.default_rng(cfg['seed'] + 9),
                 rt60=(14, 12, 10, 7.5, 5, 3.2, 2.0, 1.1) if deep else (12, 11, 9.5, 8, 6, 4.2, 2.8, 1.6))
    # keep almost all of the deep sub dry so the reverb does not smear 36–80 Hz into mud
    bass_send = 0.02 * bass if deep else 0.05 * bass
    send = (0.32 if deep else 0.38) * pad + 0.55 * bellbus + 0.55 * echo + (0.35 if deep else 0.45) * wind + bass_send
    rev = reverb(send, ir) * cfg['wet'] * (1.05 if deep else 1.25)
    mix = pad + bass + arp + mel + wind + (0.45 if deep else 0.55) * echo + rev
    # High-pass: 18 Hz in deep-bass (keep D1 ~36.7 Hz intact), 22 Hz otherwise.
    hp = 18 if deep else 22
    mix = signal.sosfilt(signal.butter(2, hp, 'hp', fs=SR, output='sos'), mix, axis=0)
    if deep:
        # slight low-shelf emphasis around 80–180 Hz, then a gentle 3 kHz air cut so bass leads
        mix = signal.sosfilt(signal.butter(1, 2800, 'lp', fs=SR, output='sos'), mix, axis=0)
    return eng, mix

# ------------------------------------------------------------------ mastering & IO
def softclip(x, ceil, knee=0.72):
    k = knee * ceil; ax = np.abs(x)
    over = np.maximum(ax - k, 0) / (ceil - k)
    comp = k + (ceil - k) * np.tanh(over)
    return np.where(ax > k, np.sign(x) * comp, x)

def write_wav(path, x):
    wavfile.write(path, SR, x.astype(np.float32))

def loudness(path):
    r = subprocess.run(['ffmpeg', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    summ = r[r.rfind('Summary:'):]
    I = float(re.search(r'I:\s+(-?[\d.]+) LUFS', summ).group(1))
    TP = float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', summ).group(1))
    LRA = float(re.search(r'LRA:\s+([\d.]+) LU', summ).group(1))
    return I, TP, LRA

def master(x, target, ceil_db, tmp, ext=None):
    ceil = 10 ** (ceil_db / 20)
    g = 0.3
    for _ in range(4):
        y = softclip(x * g, ceil)
        write_wav(tmp, y)
        I, TP, _ = loudness(tmp)
        g *= 10 ** ((target - I) / 20)
    y = softclip(x * g, ceil)
    return y, g

def encode(wav, out, br, extra=()):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ar', '48000', '-ac', '2', *extra, out], check=True)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bpm', type=float, default=CONFIG['bpm']); ap.add_argument('--transpose', type=int, default=CONFIG['transpose'])
    ap.add_argument('--seed', type=int, default=CONFIG['seed']); ap.add_argument('--wet', type=float, default=CONFIG['wet'])
    ap.add_argument('--only', choices=['theme', 'loop'])
    ap.add_argument('--deep-bass', action='store_true', help='darker gravitational Deep Bass variant')
    a = ap.parse_args(); cfg = dict(CONFIG, bpm=a.bpm, transpose=a.transpose, seed=a.seed, wet=a.wet, deep=a.deep_bass)
    tmp = os.path.join(HERE, '_work'); os.makedirs(tmp, exist_ok=True)
    deep = a.deep_bass
    loop_mp3 = 'tiny-worlds-space-deep-bass-loop.mp3' if deep else 'tiny-worlds-space-loop.mp3'
    loop_ogg = 'tiny-worlds-space-deep-bass-loop.ogg' if deep else 'tiny-worlds-space-loop.ogg'
    theme_mp3 = 'tiny-worlds-space-deep-bass.mp3' if deep else 'tiny-worlds-space-theme.mp3'
    # isolate work files so a Deep Bass render cannot clobber original loop verification assets
    loop_wav = os.path.join(tmp, 'deep_loop.wav' if deep else 'loop.wav')
    loop_ext = os.path.join(tmp, 'deep_loop_ext.npy' if deep else 'loop_ext.npy')
    theme_wav = os.path.join(tmp, 'deep_theme.wav' if deep else 'theme.wav')
    tmp_wav = os.path.join(tmp, 'deep_tmp.wav' if deep else 'tmp.wav')

    if a.only != 'theme':
        P = 60.0 / cfg['bpm'] * 8 * len(LOOP_SEQ); EXT = 4.0
        eng, mix = render('loop', cfg, extra=EXT)
        w0 = int(cfg['warm'] * SR); nP = int(round(P * SR)); nE = int(EXT * SR)
        full = mix[w0:w0 + nP + nE]
        y, g = master(full, -16.0, -1.6, tmp_wav)
        loop, ext = y[:nP], y[nP:nP + nE]
        np.save(loop_ext, ext[:nE])
        write_wav(loop_wav, loop)
        encode(loop_wav, os.path.join(HERE, loop_mp3), 128, ['-c:a', 'libmp3lame', '-b:a', '128k'])
        encode(loop_wav, os.path.join(HERE, loop_ogg), 128, ['-c:a', 'libvorbis', '-q:a', '4'])
        print(('deep ' if deep else '') + 'loop done, gain', g)
    if a.only != 'loop':
        eng, mix = render('theme', cfg)
        n = len(mix); t = np.arange(n) / SR
        fade_in = smooth(t / 7.0) ** 1.2
        fade_out = 1 - smooth((t - (n / SR - 9.0)) / 9.0)
        mix = mix * (fade_in * fade_out)[:, None]
        y, g = master(mix, -14.0, -1.6, tmp_wav)
        write_wav(theme_wav, y)
        encode(theme_wav, os.path.join(HERE, theme_mp3), 192, ['-c:a', 'libmp3lame', '-b:a', '192k'])
        print(('deep ' if deep else '') + 'theme done, gain', g)

if __name__ == '__main__':
    main()
