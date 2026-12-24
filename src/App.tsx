import { useEffect, useRef, useState } from 'react'
import { Game, type GameState } from './game/Game.ts'
import { setMuted } from './game/sound.ts'
import { HOLES } from './sim/holes.ts'
import { DEFAULT_TUNING, type Tuning } from './sim/physics.ts'

const SLIDERS: { key: keyof Tuning; label: string; low: string; high: string; min: number; max: number; flip?: boolean }[] = [
  { key: 'pace', label: 'Game speed', low: 'Calm', high: 'Snappy', min: 0.6, max: 1.4 },
  { key: 'range', label: 'Full power', low: 'Short', high: 'Long', min: 240, max: 400 },
  { key: 'glide', label: 'Slowing down', low: 'Even, crisp stop', high: 'Long tail', min: 0, max: 0.95 },
  { key: 'bounceLoss', label: 'Walls', low: 'Dead', high: 'Bouncy', min: 0.02, max: 0.5, flip: true },
  { key: 'cupTime', label: 'Cup', low: 'Strict', high: 'Forgiving', min: 0.04, max: 0.14, flip: true },
]

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const [state, setState] = useState<GameState | null>(null)
  const [lab, setLab] = useState(false)
  const [tuning, setTuning] = useState(DEFAULT_TUNING)
  const [showMap, setShowMap] = useState(false)
  const [quiet, setQuiet] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const g = new Game(canvas.current!, DEFAULT_TUNING, setState)
    game.current = g
    g.load(0)
    const onKey = (e: KeyboardEvent) => {
      // Leave Ctrl+R and Cmd+R to reload the page.
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) g.retry()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      g.destroy()
    }
  }, [])

  const tune = (t: Tuning) => {
    setTuning(t)
    setCopied(false)
    game.current?.setTuning(t)
  }
  const copy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(tuning))
    setCopied(true)
  }

  const last = state?.index === HOLES.length - 1
  const aces = state?.best.filter((s) => s === 1).length ?? 0
  const ways = state?.map?.ways.filter((w) => w.cells >= 12)

  return (
    <>
      <canvas ref={canvas} />
      {state && (
        <>
          <header>
            <nav aria-label="Holes">
              {HOLES.map((h, i) => (
                <button key={h.name} className={`dot ${state.best[i] === 1 ? 'ace' : ''}`} aria-current={i === state.index}
                  aria-label={`Hole ${i + 1}, ${h.name}`} onClick={() => game.current?.load(i)}>
                  {state.best[i] === 1 ? '★' : state.best[i] || i + 1}
                </button>
              ))}
            </nav>
            <p><strong>{HOLES[state.index].name}</strong> {state.demo ? 'Watch' : `Shots: ${state.strokes}`}</p>
          </header>

          {state.done && (
            <div className="result" role="status">
              <h1>{state.strokes === 1 ? 'Hole in one!' : `In with ${state.strokes} shots`}</h1>
              {last && <p>{aces} of {HOLES.length} holes in one</p>}
              <button className="plain" onClick={() => game.current?.retry()}>Again</button>
              <button onClick={() => game.current?.load((state.index + 1) % HOLES.length)}>{last ? 'Back to hole 1' : 'Next hole'}</button>
            </div>
          )}

          <footer>
            <button className="plain" disabled={!state.strokes && !state.demo} onClick={() => game.current?.retry()}>Back to tee</button>
            <button className="plain" aria-expanded={lab} onClick={() => setLab(!lab)}>Tune</button>
          </footer>

          {lab && (
            <section className={`lab ${state.busy ? 'away' : ''}`} aria-label="Tuning">
              {SLIDERS.map(({ key, label, low, high, min, max, flip }) => (
                <label key={key}>
                  <span>{label}</span>
                  <input type="range" min={min} max={max} step={(max - min) / 100}
                    value={flip ? min + max - tuning[key] : tuning[key]}
                    onChange={(e) => tune({ ...tuning, [key]: flip ? min + max - +e.target.value : +e.target.value })} />
                  <small><i>{low}</i><i>{high}</i></small>
                </label>
              ))}
              <div className="row">
                <button className="plain" onClick={() => tune(DEFAULT_TUNING)}>Reset</button>
                <button className="plain" onClick={copy}>{copied ? 'Copied' : 'Copy settings'}</button>
                <button className="plain" aria-pressed={quiet} onClick={() => { setMuted(!quiet); setQuiet(!quiet) }}>{quiet ? 'Sound off' : 'Sound on'}</button>
              </div>
              <div className="row">
                <button className="plain" aria-pressed={showMap} onClick={() => { setShowMap(!showMap); game.current?.setShowMap(!showMap) }}>
                  {showMap ? 'Hide winning shots' : 'Show winning shots'}
                </button>
                {showMap && <button disabled={!state.map?.ways.length} onClick={() => game.current?.playAce()}>Play one</button>}
              </div>
              {showMap && (
                <p>{!ways ? 'Trying every shot…' : ways.length ? `${ways.length} main ways in. Easiest: ${ways[0].angle}° of aim, ${ways[0].power}% of power.` : 'No reliable hole in one with these settings.'}</p>
              )}
            </section>
          )}
        </>
      )}
    </>
  )
}
