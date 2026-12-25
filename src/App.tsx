import { useEffect, useRef, useState } from 'react'
import { Game, type GameState } from './game/Game.ts'
import { COURSE, FRESH, SET } from './sim/course.ts'
import { DEFAULT_TUNING } from './sim/physics.ts'
import kept from '../ratings.json'

type Rating = 'like' | 'dislike'
const RATINGS = 'mini-golf-ratings'
/** Holes reworked since they were rated, so they need a fresh opinion. Raise the number after another rework. */
const REWORKED: Record<string, number> = { 'Dizzy Comet': 1, 'Golden River': 1, 'Bouncy Backflip': 1, 'Dizzy Mudslide': 1, 'Quiet Lookout': 1, 'Dizzy Gorge': 2, 'Swift Bumpers': 3 }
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

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const [state, setState] = useState<GameState | null>(null)
  const [settings, setSettings] = useState(false)
  const [showMap, setShowMap] = useState(false)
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

  const rate = (name: string, r: Rating) => {
    const next = { ...ratings, [name]: r }
    if (ratings[name] === r) delete next[name]
    setRatings(next)
    sendRatings({ [name]: next[name] ?? null })
    localStorage.setItem(RATINGS, JSON.stringify(next))
  }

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
              </select> {first / SET + 1} <strong>{name}</strong> <span className="clock">{clock(state.tenths)}</span>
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
            <button className="plain" aria-expanded={settings} onClick={() => setSettings(!settings)}>Settings</button>
          </footer>

          {settings && (
            <section className={`settings ${state.busy ? 'away' : ''}`} aria-label="Settings">
              <button onClick={() => { setShowMap(!showMap); setSettings(false); game.current?.setShowMap(!showMap) }}>
                {showMap ? 'Hide winning shots' : 'Show winning shots'}
              </button>
            </section>
          )}
        </>
      )}
    </>
  )
}
