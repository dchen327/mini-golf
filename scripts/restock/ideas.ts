// ideas.ts <seed>: every mix of obstacles worth trying, in a random order, for scripts/hunt.ts. A ! means the interesting way is the only way.
import { execFileSync } from 'node:child_process'

const blends = new URL('../blends.ts', import.meta.url).pathname
const ask = (what: string) => execFileSync(process.execPath, [...process.execArgv, blends, what], { encoding: 'utf8' }).trim().split('\n')
const pairs = ask('list'), balls = (p: string) => /\+(eight|beach)$/.test(p) || p.startsWith('rack+')
/** Too plain alone, a hit nobody can plan, or two bridges on top of each other. */
const SKIP = ['window!', 'door!', 'mill!', 'pool!', 'beachballs!', 'cannon+eight!', 'cannon+beach!'], skip = (k: string) => SKIP.includes(k) || /^plate\+\w+$/.test(k)
const all = [
  ...pairs.filter((p) => !balls(p)).flatMap((p) => [p, `${p}!`]),
  ...pairs.filter(balls).map((p) => `${p}!`),
  ...ask('solos').map((s) => `${s}!`),
].filter((k) => !skip(k))
let n = +(process.argv[2] ?? 1) || 1
const random = () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]] }
console.log(all.join())
