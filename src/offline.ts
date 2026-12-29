// Installing the game, playing it without a connection, and noticing new versions.
import { useSyncExternalStore } from 'react'

interface InstallPrompt extends Event { prompt(): Promise<unknown> }
/** `saved`: a full copy is on this device. `fresh`: a newer version than the one on screen is ready. `back`: the player just opened the game or came back to it, and hasn't touched it yet. */
interface Offline { saved: boolean; fresh: boolean; back: boolean; install: InstallPrompt | null; done: boolean }
let now: Offline = { saved: false, fresh: false, back: true, install: null, done: false }
const watchers = new Set<() => void>()
const set = (change: Partial<Offline>) => { now = { ...now, ...change }; watchers.forEach((f) => f()) }
export const useOffline = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f) } }, () => now)

export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
/** iPhones and iPads have no install button of their own. New iPads say they're Macs. */
export const APPLE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** Browsers inside chat apps can't install anything. */
export const IN_CHAT = /MicroMessenger|FBAN|FBAV|Instagram|Line\//.test(navigator.userAgent)
/** A phone or tablet browser, where installing is worth a button on the main screen. */
export const HANDHELD = matchMedia('(pointer: coarse)').matches && !installed()
/** Open the phone's own install question. It can be asked only once per visit. */
export function askInstall() {
  const { install } = now
  set({ install: null })
  void install?.prompt().catch(() => {})
}

const UPDATED = 'mini-golf-updated'
/** May the page reload by itself for this version? Only once each, so a deploy that's half finished can't make it loop. */
export function mayUpdate() {
  try {
    if (sessionStorage.getItem(UPDATED) === waiting) return false
    sessionStorage.setItem(UPDATED, waiting)
    return true
  } catch { return false }
}

/** The script of the newer version. */
let waiting = ''
/** Is the saved copy a different version from this page? */
async function newer() {
  const mine = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.getAttribute('src'), keys = (await caches.keys()).filter((k) => k.startsWith('mini-golf-'))
  const page = await (await caches.open(keys[keys.length - 1])).match('/')
  const text = (await page?.text()) ?? ''
  if (!mine || !text || text.includes(mine)) return false
  waiting = text.match(/\/assets\/index-[\w-]+\.js/)?.[0] ?? ''
  return !!waiting
}

export function startOffline() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set({ install: e as InstallPrompt }) })
  addEventListener('appinstalled', () => set({ install: null, done: true }))
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const { serviceWorker } = navigator
  // Reloading is fine right after coming back, but not once someone is lining up a shot.
  let timer = 0
  const cameBack = () => { clearTimeout(timer); set({ back: true }); timer = window.setTimeout(() => set({ back: false }), 15_000) }
  const touched = () => { if (now.back) { clearTimeout(timer); set({ back: false }) } }
  cameBack()
  for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, touched, true)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cameBack() })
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
