import { useEffect, useRef, useState } from 'react'
import { Game, type GameState } from './game/Game.ts'
import { setMuted } from './game/sound.ts'
import { COURSE, FRESH, SET } from './sim/course.ts'
import { DEFAULT_TUNING, type Tuning } from './sim/physics.ts'
import kept from '../ratings.json'

type Rating = 'like' | 'dislike'
const RATINGS = 'mini-golf-ratings'
/** Holes reworked since they were rated, so they need a fresh opinion. Raise the number after another rework. */
const REWORKED: Record<string, number> = { 'Dizzy Comet': 1, 'Golden River': 1, 'Bouncy Backflip': 1, 'Dizzy Mudslide': 1, 'Quiet Lookout': 1, 'Dizzy Gorge': 2, 'Swift Bumpers': 1 }
const FIRST_FIVE = ['Dizzy Comet', 'Golden River', 'Bouncy Backflip', 'Dizzy Mudslide', 'Quiet Lookout']

/** Ratings made in this browser, or the project's own if there are none. */
function savedRatings(): Record<string, Rating> {
  try {
    const mine = JSON.parse(localStorage.getItem(RATINGS) ?? 'null') as Record<string, Rating> | null
    const note = localStorage.getItem(`${RATINGS}-reworked`)
    // The first version of this note was just a date, covering five holes.
    const seen: Record<string, number> = note === '2026-12-24' ? Object.fromEntries(FIRST_FIVE.map((n) => [n, 1])) : JSON.parse(note ?? '{}')
    if (mine) {
      for (const [name, version] of Object.entries(REWORKED)) if ((seen[name] ?? 0) < version) delete mine[name]
      localStorage.setItem(RATINGS, JSON.stringify(mine))
    }
    localStorage.setItem(`${RATINGS}-reworked`, JSON.stringify(REWORKED))
    return mine ?? (kept as Record<string, Rating>)
  } catch { return kept as Record<string, Rating> }
}

type Shelf = 'New' | 'Favorites' | 'All'
/** The holes in a collection, as positions in COURSE. */
function holesIn(shelf: Shelf, ratings: Record<string, Rating>) {
  const all = COURSE.map((_, i) => i)
  return shelf === 'New' ? FRESH : shelf === 'All' ? all : all.filter((i) => ratings[COURSE[i].name] === 'like')
}

/** Development only: also save ratings to ratings.json in the project. */
function sendRatings(changes: Record<string, Rating | null>) {
  if (import.meta.env.DEV && Object.keys(changes).length)
    void fetch('/__ratings', { method: 'POST', body: JSON.stringify(changes) }).catch(() => {})
}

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
  const [copied, setCopied] = useState('')
  const [ratings, setRatings] = useState(savedRatings)
  // The list is fixed when a collection is opened, so rating a hole doesn't move it.
  const [{ shelf, list }, setShelf] = useState<{ shelf: Shelf; list: number[] }>({ shelf: 'New', list: FRESH })

  useEffect(() => {
    const g = new Game(canvas.current!, DEFAULT_TUNING, setState)
    game.current = g
    g.load(FRESH[0] ?? 0)
    const onKey = (e: KeyboardEvent) => {
      // Leave Ctrl+R and Cmd+R to reload the page.
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) g.restart()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      g.destroy()
    }
  }, [])

  const tune = (t: Tuning) => {
    setTuning(t)
    setCopied('')
    game.current?.setTuning(t)
  }
  const copy = async (what: string, text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(what)
  }
  const rate = (name: string, r: Rating) => {
    const next = { ...ratings, [name]: r }
    if (ratings[name] === r) delete next[name]
    setRatings(next)
    sendRatings({ [name]: next[name] ?? null })
    setCopied('')
    localStorage.setItem(RATINGS, JSON.stringify(next))
  }
  const ratingText = (['like', 'dislike'] as const)
    .map((r) => `${r}: ${Object.keys(ratings).filter((n) => ratings[n] === r).join(', ') || 'none'}`).join('\n')

  const index = state?.index ?? 0
  const open = (next: Shelf) => {
    const holes = holesIn(next, ratings)
    setShelf({ shelf: next, list: holes })
    game.current?.load(holes[0])
  }
  const spot = Math.max(0, list.indexOf(index)), first = spot - (spot % SET)
  const set = list.slice(first, first + SET)
  const last = spot === first + set.length - 1
  const go = (to: number) => game.current?.load(list[to])
  const name = COURSE[index].name
  const times = set.map((i) => state?.best[i] ?? 0).filter(Boolean)
  const clock = (tenths: number) => `${(tenths / 10).toFixed(1)}s`
  const routes = state?.map?.routes

  return (
    <>
      <canvas ref={canvas} className={state?.aiming ? 'aiming' : ''} />
      {state && (
        <>
          <header>
            <nav aria-label="Holes">
              <button className="dot" aria-label="Previous set" onClick={() => go(first ? first - SET : Math.floor((list.length - 1) / SET) * SET)}>‹</button>
              {set.map((hole, i) => {
                const best = state.best[hole]
                return (
                  <button key={hole} className={`dot ${best ? 'ace' : ''}`} aria-current={hole === index}
                    aria-label={`Hole ${i + 1}, ${COURSE[hole].name}`} onClick={() => go(first + i)}>
                    {best ? '★' : i + 1}
                  </button>
                )
              })}
              <button className="dot" aria-label="Next set" onClick={() => go(first + SET < list.length ? first + SET : 0)}>›</button>
            </nav>
            <p>
              <select aria-label="Collection" value={shelf} onChange={(e) => { open(e.target.value as Shelf); e.target.blur() }}>
                {(['New', 'Favorites', 'All'] as const).map((s) => <option key={s} value={s} disabled={!holesIn(s, ratings).length}>{s}</option>)}
              </select> {first / SET + 1} <strong>{name}</strong> {state.demo ? 'Watch' : <span className="clock">{clock(state.tenths)}</span>}
            </p>
          </header>

          {state.done && (
            <div className="result" role="status">
              <h1>Hole in one!</h1>
              <p>{clock(state.tenths)}, {state.tries === 1 ? 'first try' : `${state.tries} tries`}</p>
              {last && <p>{times.length === set.length ? `Best set time: ${clock(times.reduce((a, b) => a + b, 0))}` : `${times.length} of ${set.length} holes done in this set`}</p>}
              <button className="plain" onClick={() => game.current?.restart()}>Again</button>
              <button onClick={() => go((spot + 1) % list.length)}>{!last ? 'Next hole' : spot + 1 < list.length ? 'Next set' : 'Back to the start'}</button>
            </div>
          )}

          <footer>
            <button className="plain" onClick={() => game.current?.restart()}>Restart</button>
            <div>
              <button className="plain" aria-label="Like this hole" aria-pressed={ratings[name] === 'like'} onClick={() => rate(name, 'like')}>👍</button>
              <button className="plain" aria-label="Dislike this hole" aria-pressed={ratings[name] === 'dislike'} onClick={() => rate(name, 'dislike')}>👎</button>
            </div>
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
                <button className="plain" onClick={() => copy('settings', JSON.stringify(tuning))}>{copied === 'settings' ? 'Copied' : 'Copy settings'}</button>
                <button className="plain" aria-pressed={quiet} onClick={() => { setMuted(!quiet); setQuiet(!quiet) }}>{quiet ? 'Sound off' : 'Sound on'}</button>
              </div>
              <div className="row">
                <button className="plain" disabled={!Object.keys(ratings).length} onClick={() => copy('ratings', ratingText)}>
                  {copied === 'ratings' ? 'Copied' : `Copy my ratings (${Object.keys(ratings).length})`}
                </button>
              </div>
              <div className="row">
                <button className="plain" aria-pressed={showMap} onClick={() => { setShowMap(!showMap); game.current?.setShowMap(!showMap) }}>
                  {showMap ? 'Hide winning shots' : 'Show winning shots'}
                </button>
                {showMap && <button disabled={!routes?.length} onClick={() => game.current?.playAce()}>Play one</button>}
              </div>
              {showMap && (!routes ? <p>Trying every shot…</p> : !routes.length ? <p>No reliable hole in one with these settings.</p> : (
                <ol>
                  {routes.slice(0, 3).map((r) => (
                    <li key={`${r.best.angle} ${r.best.power}`}>
                      {r.bounces} {r.bounces === 1 ? 'bounce' : 'bounces'}, {r.seconds.toFixed(1)}s, a decent player sinks it {Math.round(r.chance * 10)} in 10
                    </li>
                  ))}
                </ol>
              ))}
            </section>
          )}
        </>
      )}
    </>
  )
}
