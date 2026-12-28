// Installing the game, playing it without a connection, and noticing new versions.
import { useSyncExternalStore } from 'react'

interface InstallPrompt extends Event { prompt(): Promise<unknown> }
/** `saved`: a full copy is on this device. `fresh`: a newer version than the one on screen is ready. */
interface Offline { saved: boolean; fresh: boolean; install: InstallPrompt | null }
let now: Offline = { saved: false, fresh: false, install: null }
const watchers = new Set<() => void>()
const set = (change: Partial<Offline>) => { now = { ...now, ...change }; watchers.forEach((f) => f()) }
export const useOffline = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f) } }, () => now)

export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
/** iPhones and iPads have no install button of their own. New iPads say they're Macs. */
export const APPLE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** Is the saved copy a different version from this page? */
async function newer() {
  const mine = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.getAttribute('src'), keys = (await caches.keys()).filter((k) => k.startsWith('mini-golf-'))
  const page = await (await caches.open(keys[keys.length - 1])).match('/')
  return !!mine && !!page && !(await page.text()).includes(mine)
}

export function startOffline() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set({ install: e as InstallPrompt }) })
  addEventListener('appinstalled', () => set({ install: null }))
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const { serviceWorker } = navigator
  const check = async () => { set({ saved: true, fresh: await newer().catch(() => false) }) }
  serviceWorker.addEventListener('controllerchange', () => void check())
  void serviceWorker.ready.then(check)
  void serviceWorker.register('/sw.js').then((reg) => {
    // An installed game can stay open for days, so look again whenever it comes back into view.
    const look = () => { if (document.visibilityState === 'visible' && navigator.onLine) void reg.update().catch(() => {}) }
    document.addEventListener('visibilitychange', look)
    addEventListener('online', look)
    setInterval(look, 30 * 60_000)
  }, () => { /* Blocked, as in some private windows. The game still works online. */ })
  // Ask the browser not to clear the copy when space runs low.
  if (installed()) void navigator.storage?.persist?.().catch(() => {})
}
