import argparse, subprocess, numpy as np, os, sys
from scipy.io import wavfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from generate_space_theme import loudness, SR
H = os.path.dirname(os.path.abspath(__file__))

def dec(p):
    out = subprocess.run(['ffmpeg','-loglevel','error','-i',p,'-f','f32le','-ac','2','-ar','48000','-'],capture_output=True).stdout
    return np.frombuffer(out, np.float32).reshape(-1,2).astype(np.float64)
db = lambda v: 20*np.log10(max(v,1e-12))

ap = argparse.ArgumentParser()
ap.add_argument('--deep-bass', action='store_true')
a = ap.parse_args()
if a.deep_bass:
    files = ['tiny-worlds-space-deep-bass.mp3','tiny-worlds-space-deep-bass-loop.mp3','tiny-worlds-space-deep-bass-loop.ogg']
    loop_wav = os.path.join(H,'_work','deep_loop.wav')
    loop_ext = os.path.join(H,'_work','deep_loop_ext.npy')
    loop_mp3 = os.path.join(H,'tiny-worlds-space-deep-bass-loop.mp3')
else:
    files = ['tiny-worlds-space-theme.mp3','tiny-worlds-space-loop.mp3','tiny-worlds-space-loop.ogg']
    loop_wav = os.path.join(H,'_work','loop.wav')
    loop_ext = os.path.join(H,'_work','loop_ext.npy')
    loop_mp3 = os.path.join(H,'tiny-worlds-space-loop.mp3')

def band_rms(x, lo, hi):
    from scipy import signal
    sos = signal.butter(2, [lo, hi], 'bp', fs=SR, output='sos')
    y = signal.sosfilt(sos, x, axis=0)
    return db(np.sqrt((y**2).mean()))

for name in files:
    pth = os.path.join(H,name)
    if not os.path.exists(pth):
        print('MISSING', name); continue
    pr = subprocess.run(['ffprobe','-v','error','-show_entries','stream=codec_name,sample_rate,channels,bit_rate:format=duration,size','-of','default=nw=1',pth],capture_output=True,text=True)
    x = dec(pth)
    I,TP,LRA = loudness(pth)
    print('==',name, '\n'+pr.stdout.replace('\n',' | '))
    print(f'samples {len(x)} dur {len(x)/SR:.3f}s NaN {np.isnan(x).any()} peak {db(np.abs(x).max()):.2f} dBFS rms {db(np.sqrt((x**2).mean())):.2f} dBFS  LUFS {I} TP {TP} LRA {LRA}  clipped(|x|>=0.999): {(np.abs(x)>=0.999).sum()}')
    print(f'  bands  20-40 {band_rms(x,20,40)}  36-80 {band_rms(x,36,80)}  100-250 {band_rms(x,100,250)}  2-8k {band_rms(x,2000,8000)}  corr L/R {np.corrcoef(x[:,0],x[:,1])[0,1]:.3f}')
    if 'theme' in name or name.endswith('deep-bass.mp3'):
        print('  first 0.5s rms', db(np.sqrt((x[:SR//2]**2).mean())), 'last 0.5s rms', db(np.sqrt((x[-SR//2:]**2).mean())))

if os.path.exists(loop_wav) and os.path.exists(loop_ext):
    ref = wavfile.read(loop_wav)[1].astype(np.float64)
    ext = np.load(loop_ext).astype(np.float64)
    n = len(ext)
    err = ext - ref[:n]
    print(f'\nLOOP exactness: next-pass audio vs loop start: error {db(np.sqrt((err**2).mean())) - db(np.sqrt((ref[:n]**2).mean())):.1f} dB rel. signal')
    d = np.abs(np.diff(ref,axis=0)).max(1); wrap = np.abs(ref[0]-ref[-1]).max()
    print(f'wrap-jump {wrap:.5f} vs max sample step in file {d.max():.5f}, 99.9% step {np.percentile(d,99.9):.5f}, mean {d.mean():.5f}')
    m = dec(loop_mp3)
    print('mp3 decoded length', len(m), 'expected', len(ref))
    a0 = ref[:SR*2,0]
    best = max(range(0,3000), key=lambda k: np.dot(m[k:k+SR*2,0],a0))
    print('mp3 encoder delay samples', best, ' remaining samples after delay', len(m)-best)
    mm = m[best:best+len(ref)]
    if len(mm)==len(ref):
        e = mm-ref; print('mp3 vs wav SNR', db(np.sqrt((ref**2).mean())) - db(np.sqrt((e**2).mean())), 'dB')
        dd = np.abs(np.diff(mm,axis=0)).max(1); print('mp3 wrap step', np.abs(mm[0]-mm[-1]).max(), 'max step', dd.max())
    print('loop size bytes', os.path.getsize(loop_mp3))
else:
    print('no loop wav/ext to verify continuity')
