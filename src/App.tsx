import { useEffect, useRef, useState } from 'react'
import { DailyCard, RaceClock } from './Daily.tsx'
import { type Race, BREATHER, finished, keepRace, levels, savedRace, sendRace, today } from './daily.ts'
import { Game, type GameState } from './game/Game.ts'
import { isMuted, setMuted, sound, unlockSound } from './game/sound.ts'
import { COURSE, FRESH } from './sim/course.ts'
import { DEFAULT_TUNING } from './sim/physics.ts'
import { PRACTICE } from './sim/practice.ts'
import { APPLE, HANDHELD, IN_CHAT, askInstall, installed, mayUpdate, useOffline } from './offline.ts'
import { isNew, isPlayed, keepSession, sendPlayed } from './played.ts'
import { PUBLIC, type Rating, type Ratings, isFavorite, savedRatings, saveRatings, sendRatings } from './ratings.ts'

/** New levels are in Played once they're beaten or given stars, and leave New the next time the game is opened. */
type Shelf = 'New' | 'Played' | 'Favorites' | 'All'
/** What can be chosen. The public site leaves out holes that didn't become favorites. */
const SHELVES: Shelf[] = PUBLIC ? ['New', 'Played', 'Favorites'] : ['New', 'Played', 'Favorites', 'All']
/** Set once this player has seen the tutorial, or skipped it. */
const TAUGHT = 'mini-golf-tutorial'
const met = () => { try { return !!localStorage.getItem(TAUGHT) } catch { return true } }

/** A link straight to one hole, like #crooked-subway. It keeps working when the numbers change. */
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
/** A link to the daily race. */
const toDaily = () => location.hash === '#daily'
const linked = () => COURSE.findIndex((h) => location.hash.length > 1 && slug(h.name) === location.hash.slice(1).toLowerCase())
/** Turns text into a scrambled number. */
function scramble(text: string) {
  let n = 7
  for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 0x5bd1e995) ^ (n >>> 13)
  return Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) >>> 0
}

/** Favorites always start with these: forgiving, and each brings in one idea. Pipes, rails, timing, cannons, hills. */
const OPENERS = ['Wild Plumber', 'Brave Loop the Loop', 'Quiet Miller', 'Lucky Cannon Echo', 'Quiet Twin Peaks']

/** The holes in a collection, as positions in COURSE. */
function holesIn(shelf: Shelf, ratings: Ratings) {
  const all = COURSE.map((_, i) => i)
  if (shelf === 'All') return all
  if (shelf === 'New') return FRESH.filter((i) => isNew(i, ratings))
  if (shelf === 'Played') return FRESH.filter((i) => isPlayed(i, ratings))
  // The same order and numbers here as on the public site, which has just these. Newer favorites come after.
  const favorites = all.filter((i) => isFavorite(COURSE[i].name, {}))
  const newer = PUBLIC ? [] : all.filter((i) => !favorites.includes(i) && isFavorite(COURSE[i].name, ratings))
  // After the openers, the list itself decides the order: the same for everyone, and reshuffled whenever a favorite is added or removed.
  const deal = scramble(favorites.map((i) => COURSE[i].name).join())
  const place = new Map(favorites.map((i) => {
    const first = OPENERS.indexOf(COURSE[i].name)
    return [i, first < 0 ? scramble(deal + COURSE[i].name) : first - OPENERS.length]
  }))
  favorites.sort((a, b) => place.get(a)! - place.get(b)!)
  return [...favorites, ...newer]
}

const KEPT = 'mini-golf-shelf'
/** Load the newest version, and come back to this hole in this collection. */
function update(shelf: Shelf, hole: number) {
  const at = slug(COURSE[hole].name)
  keepSession()
  try { sessionStorage.setItem(KEPT, `${shelf} ${at}`) } catch { /* It opens in whichever collection has the hole. */ }
  history.replaceState(null, '', `#${at}`)
  location.reload()
}
/** The collection that was open before an update. */
function keptShelf() {
  try {
    const [shelf, at] = (sessionStorage.getItem(KEPT) ?? '').split(' ')
    return location.hash === `#${at}` ? SHELVES.find((s) => s === shelf) : undefined
  } catch { return undefined }
}

/** The first level in a list that hasn't been played, or else the first. */
const opening = (list: number[], ratings: Ratings) => list.find((i) => FRESH.includes(i) && !isPlayed(i, ratings)) ?? list[0] ?? 0

/** The collection to start with. A hole someone was sent a link to is always in it. */
function firstShelf(ratings: Ratings): { shelf: Shelf; list: number[]; start: number } {
  const start = linked(), kept = keptShelf()
  if (start >= 0 && kept) {
    const list = holesIn(kept, ratings)
    if (list.includes(start)) return { shelf: kept, list, start }
  }
  // In a browser the public site opens on the easy favorites, for people seeing it for the first time.
  const fresh = holesIn('New', ratings), shelf = fresh.length && (!PUBLIC || installed()) ? 'New' : 'Favorites', list = shelf === 'New' ? fresh : holesIn(shelf, ratings)
  if (start < 0 || list.includes(start)) return { shelf, list, start: start < 0 ? opening(list, ratings) : start }
  if (FRESH.includes(start)) {
    const has = isPlayed(start, ratings) ? 'Played' : 'New'
    return { shelf: has, list: holesIn(has, ratings), start }
  }
  return PUBLIC ? { shelf, list: [...list, start], start } : { shelf: 'All', list: holesIn('All', ratings), start }
}

/** Go to a hole by number or name, or copy a link to this one. */
function Picker({ list, spot, best, onGo, onClose }: { list: number[]; spot: number; best: number[]; onGo: (spot: number) => void; onClose: () => void }) {
  const [text, setText] = useState(''), [copied, setCopied] = useState(''), n = Number(text), good = Number.isInteger(n) && n >= 1 && n <= list.length
  const link = `https://mini-golf-zen.vercel.app/#${slug(COURSE[list[spot]].name)}`
  const copy = () => navigator.clipboard.writeText(link).then(() => setCopied('Link copied'), () => setCopied(link))
  return (
    <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <form className="card" role="dialog" aria-label="Choose a level" onSubmit={(e) => { e.preventDefault(); if (good) onGo(n - 1) }} onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
        <button type="button" className="close" aria-label="Close" onClick={onClose}>×</button>
        <label>Go to level
          <input autoFocus inputMode="numeric" autoComplete="off" aria-label="Level number" placeholder={`1 to ${list.length}`} value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, ''))} />
        </label>
        <button disabled={!good}>Go</button>
        <select aria-label="Hole" value={spot} onChange={(e) => onGo(+e.target.value)}>
          {list.map((hole, i) => <option key={hole} value={i}>{i + 1}. {COURSE[hole].name}{best[hole] ? ` ★ ${(best[hole] / 10).toFixed(1)}s` : ''}</option>)}
        </select>
        <button type="button" className="text" onClick={() => void copy()}>{copied || 'Copy a link to this level'}</button>
      </form>
    </div>
  )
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

function Settings({ onClose, onLearn }: { onClose: () => void; onLearn: () => void }) {
  const [quiet, setQuiet] = useState(isMuted), { saved, install } = useOffline()
  return (
    <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card settings" role="dialog" aria-label="Settings" onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
        <button className="close" aria-label="Close" autoFocus onClick={onClose}>×</button>
        <h1>Settings</h1>
        <button className="plain" role="switch" aria-checked={!quiet} onClick={() => { setMuted(!quiet); setQuiet(!quiet) }}>Sound: {quiet ? 'off' : 'on'}</button>
        <button onClick={onLearn}>Replay tutorial</button>
        {PUBLIC && install && <button onClick={askInstall}>Install as an app</button>}
        {PUBLIC && APPLE && !installed() && <p>To install, tap Share, then Add to Home Screen.</p>}
        {saved && <p>✓ Ready to play offline</p>}
      </div>
    </div>
  )
}

/** How to install without the browser's own question. */
function InstallSteps({ onClose }: { onClose: () => void }) {
  const steps = IN_CHAT ? ['Open this page in your normal browser', 'Tap Install there']
    : APPLE ? ['Tap Share', 'Tap Add to Home Screen', 'Tap Add']
    : ['Open your browser’s menu', 'Tap Install app or Add to Home screen']
  return (
    <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card" role="dialog" aria-label="Install" onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
        <button className="close" aria-label="Close" autoFocus onClick={onClose}>×</button>
        <h1>Install</h1>
        <p>Play it like any other app, even offline.</p>
        <ol>{steps.map((s) => <li key={s}>{s}</li>)}</ol>
      </div>
    </div>
  )
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const [state, setState] = useState<GameState | null>(null)
  const [ratings, setRatings] = useState(savedRatings)
  // The list is fixed when a collection is opened, so rating a hole doesn't move it.
  const [first] = useState(() => firstShelf(ratings))
  const [{ shelf, list }, setShelf] = useState<{ shelf: Shelf; list: number[] }>(first)
  const [picking, setPicking] = useState(false)
  const [setting, setSetting] = useState(false)
  const [asking, setAsking] = useState(() => !met())
  const [installing, setInstalling] = useState(false)
  const { fresh, back, install, done: justInstalled } = useOffline()
  /** The daily race: whether its card is open, the run going on, the one that counts, and one just done for fun. */
  const [daily, setDaily] = useState(toDaily)
  const [race, setRace] = useState<Race | null>(null)
  const [counted, setCounted] = useState(savedRace)
  const [fun, setFun] = useState<Race | null>(null)
  /** A race about to start, and the number on the screen. */
  const [countdown, setCountdown] = useState<{ race: Race; n: number } | null>(null)
  const racing = useRef(false)
  useEffect(() => { racing.current = !!race }, [race])
  /** The level to go back to after a race. */
  const home = useRef(first.start)

  useEffect(() => {
    const g = new Game(canvas.current!, DEFAULT_TUNING, setState)
    game.current = g
    g.load(first.start)
    if (linked() >= 0 || toDaily()) history.replaceState(null, '', location.pathname + location.search)
    // A link pasted into a page that's already open.
    const onLink = () => { if (linked() >= 0 || toDaily()) location.reload() }
    window.addEventListener('hashchange', onLink)
    const onKey = (e: KeyboardEvent) => {
      // Leave Ctrl+R and Cmd+R to reload the page.
      if (e.target instanceof HTMLInputElement) return
      // Stopping a bad shot early would be unfair to phones, which can't.
      if (racing.current) return
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) g.restart()
    }
    window.addEventListener('keydown', onKey)
    void sendRatings()
    void sendPlayed(savedRatings())
    void sendRace(savedRace()).catch(() => {})
    const onHide = () => { if (document.visibilityState === 'hidden') void sendPlayed(savedRatings()) }
    document.addEventListener('visibilitychange', onHide)
    // Stars given and races run without a connection.
    const onBack = () => { void sendRatings(); void sendRace(savedRace()).catch(() => {}) }
    window.addEventListener('online', onBack)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('online', onBack)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('hashchange', onLink)
      g.destroy()
    }
  }, [first])

  const rate = (name: string, r: Rating) => {
    const next = { ...ratings, [name]: r }
    if (ratings[name] === r) delete next[name]
    setRatings(next)
    saveRatings(next)
  }

  const index = state?.index ?? 0
  // Each ace in a race stops the clock, and the next level follows by itself.
  useEffect(() => {
    const g = game.current
    if (!race || !g) return
    g.onAce = (hole) => {
      if (hole !== levels(race.day)[race.splits.length]) return
      const now = Date.now(), next = { ...race, splits: [...race.splits, Math.max(5, race.spent + Math.round((now - race.from) / 100))], spent: 0, from: now + BREATHER }
      keepRace(next)
      setRace(next)
      if (!next.fun) setCounted(next)
    }
    return () => { g.onAce = null }
  }, [race])
  useEffect(() => {
    if (!race) return
    const over = finished(race)
    const timer = setTimeout(() => {
      if (!over) { game.current?.load(levels(race.day)[race.splits.length]); return }
      if (race.fun) setFun(race)
      setRace(null)
      game.current?.load(home.current)
      setDaily(true)
    }, Math.max(0, race.from - Date.now()) + (over ? 500 : 0))
    return () => clearTimeout(timer)
  }, [race])
  const startRace = (again: boolean) => {
    const kept = again ? null : savedRace()
    home.current = index
    setDaily(false)
    setFun(null)
    unlockSound()
    sound.count(false)
    setCountdown({ race: kept ?? { day: today(), splits: [], spent: 0, from: 0, ...(again && { fun: true }) }, n: 3 })
  }
  // The level stays hidden until the clock runs.
  useEffect(() => {
    if (!countdown) return
    const { race: next, n } = countdown
    const timer = setTimeout(() => {
      sound.count(n === 1)
      if (n > 1) { setCountdown({ race: next, n: n - 1 }); return }
      setCountdown(null)
      const going = { ...next, from: Date.now() }
      keepRace(going)
      if (!going.fun) setCounted(going)
      setRace(going)
    }, 800)
    return () => clearTimeout(timer)
  }, [countdown])
  /** Stop the clock and hide the level. A run for fun just ends. */
  const pauseRace = (show: boolean) => {
    if (race) {
      keepRace(race)
      if (!race.fun) setCounted(savedRace())
      setRace(null)
      game.current?.load(home.current)
    }
    setCountdown(null)
    setDaily(show)
  }
  useEffect(() => {
    if (!race && !countdown) return
    const onHide = () => { if (document.visibilityState === 'hidden') pauseRace(true) }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  })
  // In case the game is closed without a word.
  useEffect(() => {
    if (!race) return
    const timer = setInterval(() => keepRace(race), 500)
    return () => clearInterval(timer)
  }, [race])
  /** It may be a new day since the page was opened. */
  const openDaily = () => { setCounted(savedRace()); setFun(null); setDaily(true) }
  const open = (next: Shelf) => {
    const holes = holesIn(next, ratings)
    setShelf({ shelf: next, list: holes })
    game.current?.load(opening(holes, ratings))
  }
  /** Remember that this player has seen the tutorial, or passed on it. */
  const taught = () => { setAsking(false); try { localStorage.setItem(TAUGHT, 'done') } catch { /* Private browsing: it asks again next time. */ } }
  const learn = () => { taught(); setSetting(false); game.current?.practice(1) }
  const leave = () => { taught(); game.current?.load(index) }
  const lesson = state?.practice ?? 0
  const spot = Math.max(0, list.indexOf(index))
  const go = (to: number) => {
    let hole = list[(to + list.length) % list.length]
    if (shelf === 'New') {
      // Past the end: on to any that were skipped, or the favorites once all are played.
      if (to >= list.length) {
        const rest = list.filter((i) => !isPlayed(i, ratings))
        if (!rest.length) { open('Favorites'); return }
        hole = rest[0]
      }
    }
    // Between levels nothing is lost by loading a new version.
    if (fresh && mayUpdate()) update(shelf, hole)
    else game.current?.load(hole)
  }
  // Or right after coming back to the game, if nothing is going on.
  const idle = !!state && !state.busy && !state.done && !state.revealed && !lesson && !asking && !picking && !setting && !installing && !daily && !race && !countdown
  useEffect(() => { if (fresh && back && idle && mayUpdate()) update(shelf, index) }, [fresh, back, idle, shelf, index])
  const name = COURSE[index].name
  // On the public site only new holes can be rated.
  const starred = !PUBLIC || FRESH.includes(index)
  const clock = (tenths: number) => `${(tenths / 10).toFixed(1)}s`
  const best = state?.best[index] ?? 0
  const result = state && `${clock(state.tenths)}, ${state.tries === 1 ? 'first try' : `${state.tries} tries`}${best && best < state.tenths ? ` (best ${clock(best)})` : ''}`
  const next = <button onClick={() => go(spot + 1)}>{spot + 1 < list.length ? 'Next hole' : 'Back to the start'}</button>

  return (
    <>
      <canvas ref={canvas} className={state?.aiming ? 'aiming' : ''} />
      {state && lesson > 0 && (
        <>
          <header><nav><span className="count">Tutorial {lesson} of {PRACTICE.length}</span></nav></header>
          {!state.done && (
            <div className="coach">
              <p role="status">{{ '': PRACTICE[lesson - 1].text, more: 'So close! Drag a bit further', less: 'Too hard! Drag a bit less', aim: 'Copy the moving finger' }[state.tip]}</p>
              <button className="text" onClick={leave}>Skip</button>
            </div>
          )}
          {state.done && (
            <div className="result" role="status">
              <h1>{lesson < PRACTICE.length ? 'Nice shot!' : 'You’ve got it!'}</h1>
              {lesson === PRACTICE.length && <p>Every level can be done in one shot. If you miss, just try again.</p>}
              <button onClick={() => { if (lesson < PRACTICE.length) game.current?.practice(lesson + 1); else leave() }}>{lesson < PRACTICE.length ? 'Next' : 'Start playing'}</button>
            </div>
          )}
        </>
      )}
      {asking && !lesson && (
        <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) leave() }}>
          <div className="card" role="dialog" aria-label="Tutorial">
            <button className="close" aria-label="Close" onClick={leave}>×</button>
            <h1>New here?</h1>
            <p>Learn how to shoot in two quick levels.</p>
            <button onClick={learn}>Play the tutorial</button>
            <button className="text" onClick={leave}>Skip to the levels</button>
          </div>
        </div>
      )}
      {picking && state && !lesson && <Picker list={list} spot={spot} best={state.best} onClose={() => setPicking(false)} onGo={(to) => { setPicking(false); go(to) }} />}
      {installing && !lesson && <InstallSteps onClose={() => setInstalling(false)} />}
      {setting && !lesson && <Settings onClose={() => setSetting(false)} onLearn={learn} />}
      {countdown && <div className="veil countdown" role="status"><span key={countdown.n}>{countdown.n}</span></div>}
      {daily && !asking && !lesson && !race && !countdown && <DailyCard key={today()} day={today()} race={counted} fun={fun} onStart={startRace} onClose={() => setDaily(false)} />}
      {state && !lesson && race && (
        <>
          <header>
            <nav><span className="count">Daily {levels(race.day).indexOf(index) + 1 || 1} of {levels(race.day).length}</span></nav>
            <p><strong>{name}</strong> <RaceClock race={race} /></p>
          </header>
          <footer className="racing"><button className="plain" onClick={() => pauseRace(!race.fun)}>{race.fun ? 'Leave the race' : 'Pause'}</button></footer>
        </>
      )}
      {state && !lesson && !race && (
        <>
          <button className="today" onClick={openDaily}>{finished(counted) ? 'Daily ✓' : 'Daily'}</button>
          {PUBLIC && HANDHELD && !justInstalled && <button className="install" onClick={() => { if (install) askInstall(); else setInstalling(true) }}>Install</button>}
          <header>
            <nav aria-label="Holes">
              <button className="dot" aria-label="Previous hole" onClick={() => go(spot - 1)}>‹</button>
              <button className="count" aria-label={`Level ${spot + 1} of ${list.length}. Choose a level`} onClick={() => setPicking(true)}>{state.best[index] ? '★ ' : ''}{spot + 1} of {list.length}</button>
              <button className="dot" aria-label="Next hole" onClick={() => go(spot + 1)}>›</button>
            </nav>
            <p>
              <select aria-label="Collection" value={shelf} onChange={(e) => { open(e.target.value as Shelf); e.target.blur() }}>
                {SHELVES.map((s) => <option key={s} value={s} disabled={!holesIn(s, ratings).length}>{s}</option>)}
              </select> <strong>{name}</strong> <span className="clock">{clock(state.tenths)}</span>
            </p>
          </header>

          {state.done && !state.review && (
            <div className="result" role="status">
              <h1>Hole in one!</h1>
              <p>{result}</p>
              {starred && <Stars value={ratings[name]} onRate={(n) => rate(name, n)} />}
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
          {fresh && !state.done && !state.revealed && !state.aiming && <button className="update" onClick={() => update(shelf, index)}>New version ready. Tap to update</button>}
          {!state.done && (
            <footer>
              {starred && <Stars value={ratings[name]} onRate={(n) => rate(name, n)} />}
              <button className="plain" onClick={() => game.current?.setShowMap(!state.revealed)}>
                {state.revealed ? 'Hide winning shots' : 'Reveal winning shots'}
              </button>
              <button className="gear" aria-label="Settings" onClick={() => setSetting(true)}>
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="2.2" />
                  <path strokeWidth="3.4" d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M19.2 4.8l-2.1 2.1M6.9 17.1l-2.1 2.1" />
                </svg>
              </button>
            </footer>
          )}
        </>
      )}
    </>
  )
}
