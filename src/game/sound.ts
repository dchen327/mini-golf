// Small synthesised sounds, so there are no files to load.
let ctx: AudioContext | null = null
let muted = false

export function setMuted(m: boolean) { muted = m }
/** Browsers only allow sound after a tap, so call this from one. */
export function unlockSound() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
}

function tone(freq: number, to: number, length: number, volume: number, type: OscillatorType = 'sine', delay = 0) {
  if (!ctx || muted) return
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + length)
  gain.gain.setValueAtTime(volume, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length)
}

export const sound = {
  putt: (power: number) => tone(500 + 300 * power, 180, 0.07, 0.15 + 0.25 * power, 'triangle'),
  /** strength 0-1 */
  wall: (strength: number) => tone(260 + 320 * strength, 120, 0.09, 0.04 + 0.3 * strength, 'triangle'),
  boost: () => tone(200, 900, 0.25, 0.1, 'sawtooth'),
  sink: () => [0, 0.07, 0.12].forEach((d, i) => tone(420 - i * 90, 110, 0.1, 0.3 - i * 0.07, 'triangle', d)),
  ace: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.3, 0.16, 'triangle', 0.18 + i * 0.09)),
}
