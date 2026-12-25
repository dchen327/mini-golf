import { useEffect, useRef, useState } from 'react'
import { Game, type GameState } from './game/Game.ts'
import { COURSE, FRESH, SET } from './sim/course.ts'
import { DEFAULT_TUNING } from './sim/physics.ts'
import { type Rating, type Ratings, isFavorite, savedRatings, saveRatings, sendRatings } from './ratings.ts'

type Shelf = 'New' | 'Favorites' | 'All'
/** The holes in a collection, as positions in COURSE. */
function holesIn(shelf: Shelf, ratings: Ratings) {
  const all = COURSE.map((_, i) => i)
  return shelf === 'New' ? FRESH : shelf === 'All' ? all : all.filter((i) => isFavorite(COURSE[i].name, ratings))
}

function Stars({ value, onRate }: { value?: Rating; onRate: (stars: Rating) => void }) {
  const stars = typeof value === 'number' ? value : 0
  return (
    <div className="stars" role="group" aria-label="Rate this hole">
      {([1, 2, 3, 4, 5] as const).map((n) => (
        <button key={n} className={n <= stars ? 'lit' : ''} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`} aria-pressed={n === stars} onClick={() => onRate(n)}>★</button>
      ))}
    </div>
  )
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
    void sendRatings()
    return () => {
      window.removeEventListener('keydown', onKey)
      g.destroy()
    }
  }, [])

  const rate = (name: string, r: Rating) => {
    const next = { ...ratings, [name]: r }
    if (ratings[name] === r) delete next[name]
    setRatings(next)
    saveRatings(next)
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
              <Stars value={ratings[name]} onRate={(n) => rate(name, n)} />
              <button className="plain" onClick={() => game.current?.restart()}>Again</button>
              <button onClick={() => go((spot + 1) % list.length)}>{!last ? 'Next hole' : spot + 1 < list.length ? 'Next set' : 'Back to the start'}</button>
            </div>
          )}

          <footer>
            <button className="plain" onClick={() => game.current?.restart()}>Restart</button>
            <Stars value={ratings[name]} onRate={(n) => rate(name, n)} />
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
