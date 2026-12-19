// Freezer reminders on this device: the service worker, the push subscription, and the server's copy of it.
import { call } from './sync'

export type ReminderSupport = 'ok' | 'install' | 'unsupported'

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** iPhones only allow notifications for a web app opened from the Home Screen. */
export function reminderSupport(): ReminderSupport {
  if (!('serviceWorker' in navigator)) return 'unsupported'
  if ('PushManager' in window && 'Notification' in window) return 'ok'
  return /iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone() ? 'install' : 'unsupported'
}

export function registerServiceWorker() {
  if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('service worker', err))
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (reminderSupport() !== 'ok') return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

async function ok(res: Response): Promise<Response> {
  if (res.ok) return res
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(body.error ?? `${res.status} ${res.statusText}`)
}

/** Tells the server about this device. Run again on each visit, so it keeps the phone's current time zone. */
export async function saveSubscription(sub: PushSubscription) {
  const { endpoint, keys } = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  await ok(await call('PUT', '/api/push', JSON.stringify({ endpoint, p256dh: keys.p256dh, auth: keys.auth, tz })))
}

/** Must start inside the tap: Safari only asks for permission from a user gesture. */
export async function enableReminders(): Promise<void> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notifications are turned off for Radish. Turn them on in Settings → Notifications.')
  const { key } = (await (await ok(await fetch('/api/push/key'))).json()) as { key: string }
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }))
  await saveSubscription(sub)
}

export async function disableReminders(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) return
  await ok(await call('DELETE', '/api/push', JSON.stringify({ endpoint: sub.endpoint })))
  await sub.unsubscribe()
}

export async function sendTestReminder(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) throw new Error('Reminders are off on this device')
  await ok(await call('POST', '/api/push/test', JSON.stringify({ endpoint: sub.endpoint })))
}
