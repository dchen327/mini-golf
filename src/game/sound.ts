// Small synthesised sounds, so there are no files to load.
let ctx: AudioContext | null = null
const MUTED = 'mini-golf-muted'
let muted = (() => { try { return localStorage.getItem(MUTED) === 'yes' } catch { return false } })()
export const isMuted = () => muted
export function setMuted(on: boolean) {
  muted = on
  try { localStorage.setItem(MUTED, on ? 'yes' : 'no') } catch { /* Private browsing: it lasts until the page closes. */ }
}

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
  kick: () => tone(340, 880, 0.12, 0.28, 'square'),
  button: () => { tone(520, 520, 0.06, 0.25, 'square'); tone(780, 780, 0.1, 0.2, 'square', 0.07) },
  fuse: () => { tone(900, 1500, 0.32, 0.07, 'sawtooth'); tone(200, 120, 0.08, 0.2, 'triangle') },
  boom: () => { tone(150, 32, 0.45, 0.5, 'sawtooth'); tone(80, 28, 0.55, 0.5); tone(500, 1100, 0.5, 0.08, 'sine', 0.08) },
  pipe: () => { tone(620, 160, 0.16, 0.25); tone(180, 640, 0.14, 0.25, 'sine', 0.26) },
  portal: () => { tone(300, 1100, 0.18, 0.16); tone(1100, 420, 0.2, 0.12, 'sine', 0.1) },
  /** Glass, but muffled: a soft thump and a few gentle chimes. */
  smash: () => { tone(230, 110, 0.12, 0.2, 'triangle'); [880, 1175, 700].forEach((f, i) => tone(f, f * 0.85, 0.16, 0.05, 'sine', 0.02 + i * 0.045)) },
  skip: () => { tone(520, 1150, 0.07, 0.2); tone(900, 1500, 0.06, 0.07, 'sine', 0.03) },
  crumble: () => { tone(210, 70, 0.14, 0.32, 'square'); tone(130, 50, 0.2, 0.25, 'triangle', 0.04) },
  thud: () => { tone(170, 70, 0.12, 0.35, 'triangle'); tone(420, 260, 0.06, 0.12, 'square') },
  door: () => { tone(190, 130, 0.08, 0.25, 'triangle'); tone(150, 90, 0.09, 0.2, 'triangle', 0.13) },
  jump: () => tone(260, 760, 0.28, 0.2),
  boing: () => { tone(180, 620, 0.16, 0.3, 'triangle'); tone(620, 300, 0.18, 0.15, 'sine', 0.12) },
  clank: () => { tone(1400, 900, 0.08, 0.14, 'square'); tone(2100, 1500, 0.1, 0.07, 'square', 0.02) },
  /** Pool balls clicking, or a hollow bop. */
  knock: (light: boolean) => (light ? tone(240, 150, 0.16, 0.24, 'sine') : tone(1150, 820, 0.05, 0.2, 'triangle')),
  shrink: () => { tone(620, 1240, 0.22, 0.14); tone(930, 1660, 0.18, 0.07, 'sine', 0.06) },
  split: () => [659, 880, 1109].forEach((f, i) => tone(f, f, 0.3, 0.08, 'sine', i * 0.05)),
  /** A wooden chime, higher the further up the board, 0-1. */
  plink: (up: number) => { const note = [523, 587, 659, 784, 880, 1047][Math.max(0, Math.min(5, Math.floor(up * 6)))]; tone(note, note * 0.99, 0.22, 0.07) },
  /** 3, 2, 1, go. */
  count: (go: boolean) => tone(go ? 880 : 523, go ? 880 : 523, go ? 0.35 : 0.14, 0.12),
  grind: () => tone(900 + Math.random() * 500, 700, 0.05, 0.035, 'sawtooth'),
  splash: () => { tone(240, 60, 0.35, 0.3, 'sawtooth'); tone(700, 200, 0.2, 0.12, 'sine', 0.05) },
  sink: () => [0, 0.07, 0.12].forEach((d, i) => tone(420 - i * 90, 110, 0.1, 0.3 - i * 0.07, 'triangle', d)),
  ace: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.3, 0.16, 'triangle', 0.18 + i * 0.09)),
}
