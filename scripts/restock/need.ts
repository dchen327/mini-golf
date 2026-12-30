// Should more levels be made? Yes when whoever has played the most has fewer than 100 new ones left.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { FRESH } from '../../src/sim/course.ts'

/** New never grows past this, however many are reported as played, so nobody can fill the game by sending made-up numbers. */
const LOW = 100, MOST = 500
const force = process.argv[2] === 'force'
const { most } = await (await fetch('https://mini-golf-zen-god.vercel.app/api/played')).json() as { most: number }
const left = FRESH.length - Math.min(most, FRESH.length)
const recent = execFileSync('git', ['log', '--since=20 hours ago', '--grep=^Restock:', '--format=%h'], { encoding: 'utf8' }).trim()
const go = force || (left < LOW && FRESH.length < MOST && !recent)
console.log(`${FRESH.length} new levels, ${left} left for whoever played the most.${recent ? ' Already restocked in the last 20 hours.' : ''} ${go ? 'Making more.' : 'Nothing to do.'}`)
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `go=${go}\n`)
