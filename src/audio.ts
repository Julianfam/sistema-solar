/** Optional ambient loops (original, made for Tiny Worlds). Off by default; starts only after a user tap. */
export type SoundMode = 'off' | 'space' | 'bass'
const FILES: Record<Exclude<SoundMode, 'off'>, string> = {
  space: 'tiny-worlds-space-loop',
  bass: 'tiny-worlds-space-deep-bass-loop',
}
let ctx: AudioContext | null = null
let gain: GainNode | null = null
let node: AudioBufferSourceNode | null = null
let mode: SoundMode = 'off'
const buffers = new Map<string, AudioBuffer>()
let token = 0

function ext(): 'ogg' | 'mp3' {
  const a = document.createElement('audio')
  return a.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3'
}

export function soundMode(): SoundMode {
  return mode
}

export async function setSound(next: SoundMode): Promise<void> {
  const my = ++token
  mode = next
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ctx = new AC()
      gain = ctx.createGain()
      gain.gain.value = 0
      gain.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') await ctx.resume()
    const g = gain!
    const now = ctx.currentTime
    g.gain.cancelScheduledValues(now)
    g.gain.setValueAtTime(g.gain.value, now)
    g.gain.linearRampToValueAtTime(0, now + 0.5)
    const old = node
    if (old) setTimeout(() => { try { old.stop() } catch { /* already stopped */ } }, 600)
    node = null
    if (next === 'off') return
    const url = `/audio/${FILES[next]}.${ext()}`
    let buf = buffers.get(url)
    if (!buf) {
      const res = await fetch(url)
      buf = await ctx.decodeAudioData(await res.arrayBuffer())
      buffers.set(url, buf)
    }
    if (my !== token) return // a newer choice took over
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    src.connect(g)
    src.start()
    node = src
    const t = ctx.currentTime
    g.gain.cancelScheduledValues(t)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.55, t + 1.2)
  } catch {
    mode = 'off'
  }
}
