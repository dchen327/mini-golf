import { useEffect, useRef, useState } from 'react'
import { Game, type GameState } from './game/Game.ts'
import { COURSE, FRESH } from './sim/course.ts'
import { DEFAULT_TUNING } from './sim/physics.ts'
import { PUBLIC, type Rating, type Ratings, isFavorite, savedRatings, saveRatings, sendRatings } from './ratings.ts'

type Shelf = 'New' | 'Favorites' | 'All'
/** The first holes on the public site, easiest first, so new players learn one thing at a time: bouncing off walls, a slope, then water. */
const STARTERS = ['Wild Switchback', 'Brave Bobsled', 'Crooked Switchyard']
/** Turns text into a scrambled number. */
function scramble(text: string) {
  let n = 7
  for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 0x5bd1e995) ^ (n >>> 13)
  return Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) >>> 0
}

/** The holes in a collection, as positions in COURSE. */
function holesIn(shelf: Shelf, ratings: Ratings) {
  const all = COURSE.map((_, i) => i)
  if (shelf !== 'Favorites') return shelf === 'New' ? FRESH : all
  const favorites = all.filter((i) => isFavorite(COURSE[i].name, ratings))
  if (!PUBLIC) return favorites
  // The list itself decides the order: the same for everyone, and reshuffled whenever a favorite is added or removed.
  const deal = scramble(favorites.map((i) => COURSE[i].name).join())
  const place = new Map(favorites.map((i) => {
    const start = STARTERS.indexOf(COURSE[i].name)
    return [i, start < 0 ? scramble(deal + COURSE[i].name) : start - STARTERS.length]
  }))
  return favorites.sort((a, b) => place.get(a)! - place.get(b)!)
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
  const [ratings, setRatings] = useState(savedRatings)
  // The list is fixed when a collection is opened, so rating a hole doesn't move it.
  const [{ shelf, list }, setShelf] = useState<{ shelf: Shelf; list: number[] }>(() => {
    const first = PUBLIC ? 'Favorites' : 'New'
    return { shelf: first, list: holesIn(first, ratings) }
  })

  useEffect(() => {
    const g = new Game(canvas.current!, DEFAULT_TUNING, setState)
    game.current = g
    g.load((PUBLIC ? holesIn('Favorites', {}) : FRESH)[0] ?? 0)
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
  const spot = Math.max(0, list.indexOf(index))
  const go = (to: number) => game.current?.load(list[(to + list.length) % list.length])
  const name = COURSE[index].name
  const clock = (tenths: number) => `${(tenths / 10).toFixed(1)}s`
  const best = state?.best[index] ?? 0
  const result = state && `${clock(state.tenths)}, ${state.tries === 1 ? 'first try' : `${state.tries} tries`}${best && best < state.tenths ? ` (best ${clock(best)})` : ''}`
  const next = <button onClick={() => go(spot + 1)}>{spot + 1 < list.length ? 'Next hole' : 'Back to the start'}</button>

  return (
    <>
      <canvas ref={canvas} className={state?.aiming ? 'aiming' : ''} />
      {state && (
        <>
          <header>
            <nav aria-label="Holes">
              <button className="dot" aria-label="Previous hole" onClick={() => go(spot - 1)}>‹</button>
              <select aria-label="Hole" value={spot} onChange={(e) => { go(+e.target.value); e.target.blur() }}>
                {list.map((hole, i) => <option key={hole} value={i}>{i + 1}. {COURSE[hole].name}{state.best[hole] ? ` ★ ${clock(state.best[hole])}` : ''}</option>)}
              </select>
              <span className="count" aria-hidden="true">{state.best[index] ? '★ ' : ''}{spot + 1} of {list.length}</span>
              <button className="dot" aria-label="Next hole" onClick={() => go(spot + 1)}>›</button>
            </nav>
            <p>
              {!PUBLIC && <select aria-label="Collection" value={shelf} onChange={(e) => { open(e.target.value as Shelf); e.target.blur() }}>
                {(['New', 'Favorites', 'All'] as const).map((s) => <option key={s} value={s} disabled={!holesIn(s, ratings).length}>{s}</option>)}
              </select>} <strong>{name}</strong> <span className="clock">{clock(state.tenths)}</span>
            </p>
          </header>

          {state.done && !state.review && (
            <div className="result" role="status">
              <h1>Hole in one!</h1>
              <p>{result}</p>
              {!PUBLIC && <Stars value={ratings[name]} onRate={(n) => rate(name, n)} />}
              <button className="plain" onClick={() => game.current?.restart()}>Again</button>
              {next}
              <button className="reveal" onClick={() => void game.current?.setReview(true)}>Reveal winning shots</button>
            </div>
          )}
          {state.done && state.review && (
            <div className="review">
              <p><strong>{result}</strong></p>
              <button className="plain" onClick={() => void game.current?.setReview(false)}>Back</button>
              <button className="plain" onClick={() => game.current?.restart()}>Again</button>
              {next}
            </div>
          )}

          {state.revealed && !state.done && !state.aiming && !state.tries && <p className="hint">Pull back until the dot turns green</p>}
          {!state.done && (
            <footer>
              {!PUBLIC && <Stars value={ratings[name]} onRate={(n) => rate(name, n)} />}
              <button className="plain" onClick={() => game.current?.setShowMap(!state.revealed)}>
                {state.revealed ? 'Hide winning shots' : 'Reveal winning shots'}
              </button>
            </footer>
          )}
        </>
      )}
    </>
  )
}
