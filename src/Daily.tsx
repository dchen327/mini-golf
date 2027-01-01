import { useEffect, useState } from 'react'
import { type Race, type Run, NAME_OK, board, brag, clock, finished, keepName, levels, myTag, nice, parts, running, savedName, sendRace, total } from './daily.ts'
import { HANDHELD, installed } from './offline.ts'

/** The running clock. */
export function RaceClock({ race }: { race: Race }) {
  const [now, setNow] = useState(() => running(race))
  useEffect(() => {
    const tick = () => setNow(running(race))
    const timer = setInterval(tick, 50)
    return () => clearInterval(timer)
  }, [race])
  return <span className="clock">{clock(now)}</span>
}

function Board({ runs, mine }: { runs: Run[]; mine: string }) {
  const sorted = [...runs].sort((a, b) => total(a.splits) - total(b.splits))
  return (
    <ol className="board" aria-label="Leaderboard">
      {sorted.map((r) => (
        <li key={r.id} className={r.id === mine ? 'me' : ''}>
          <span className="place">{1 + sorted.filter((o) => total(o.splits) < total(r.splits)).length}</span>
          <span className="who"><b>{r.name}</b><small>{parts(r.splits)}</small></span>
          <b>{clock(total(r.splits))}</b>
        </li>
      ))}
    </ol>
  )
}

/** Before, during and after today's race. `race` is the run that counts, `fun` one just finished that doesn't. */
export function DailyCard({ day, race, fun, onStart, onClose }: { day: string; race: Race | null; fun: Race | null; onStart: (fun: boolean) => void; onClose: () => void }) {
  const [runs, setRuns] = useState<Run[] | null>(null), [failed, setFailed] = useState(false), [mine, setMine] = useState('')
  const [name, setName] = useState(savedName), [naming, setNaming] = useState(() => !savedName()), [said, setSaid] = useState('')
  const done = finished(race), count = levels(day).length
  // `name` only matters here once it's saved.
  useEffect(() => {
    let on = true
    const look = async () => {
      try {
        const list = (await sendRace(race)) ?? (await board(day)), tag = await myTag()
        if (on) { setRuns(list); setMine(tag); setFailed(false) }
      } catch { if (on) setFailed(true) }
    }
    void look()
    window.addEventListener('online', look)
    return () => { on = false; window.removeEventListener('online', look) }
  }, [day, race, naming])

  const good = NAME_OK.test(name) && !!name.trim()
  const share = async () => {
    const text = brag(race!)
    if ((HANDHELD || installed()) && navigator.share) { await navigator.share({ text }).catch(() => {}); return }
    await navigator.clipboard.writeText(text).then(() => setSaid('Copied'), () => setSaid('Couldn’t copy'))
  }
  return (
    <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card daily" role="dialog" aria-label="Daily race" onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
        <button className="close" aria-label="Close" onClick={onClose}>×</button>
        <h1>Daily race</h1>
        {!race && <p>{nice(day)}. {count} levels, one clock, the same for everyone. Only your first run counts.</p>}
        {race && !done && <p>You’re on level {race.splits.length + 1} of {count}, and the clock is still running!</p>}
        {done && <p className="time"><strong>{clock(total(race!.splits))}</strong>{parts(race!.splits)}</p>}
        {fun && <p>Just for fun: {clock(total(fun.splits))}</p>}
        {!done && <button autoFocus onClick={() => onStart(false)}>{race ? 'Keep going' : 'Start'}</button>}
        {done && naming && (
          <form onSubmit={(e) => { e.preventDefault(); if (good) { keepName(name.trim()); setName(name.trim()); setNaming(false) } }}>
            <label>Your name on the leaderboard
              <input autoComplete="nickname" maxLength={14} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button disabled={!good}>Save my time</button>
            <p className="small">Everyone who plays can see it.</p>
          </form>
        )}
        {runs && runs.length > 0 && <Board runs={runs} mine={mine} />}
        {runs && !runs.length && !(done && naming) && <p className="small">Nobody has finished today’s race yet.</p>}
        {failed && <p className="small" role="status">{done && !naming ? 'No connection. Your time is saved and goes up once you’re back online.' : 'The leaderboard needs a connection.'}</p>}
        {done && !naming && <button onClick={() => void share()}>{said || 'Share my time'}</button>}
        {done && !naming && (
          <div className="row">
            <button className="text" onClick={() => onStart(true)}>Race again for fun</button>
            <button className="text" onClick={() => setNaming(true)}>Change name</button>
          </div>
        )}
      </div>
    </div>
  )
}
