import { describe, expect, it } from 'vitest'
import { parsePushSub } from './app.ts'
import { b64u, encryptPayload, pushSubsIn, unb64u, vapidAuth, vapidFromEnv, type Vapid } from './push.ts'
import { sendFreezerReminders } from './reminders.ts'
import { openSqlite } from './sqlite.ts'

const jwk = (publicKey: string, d?: string): JsonWebKey => {
  const p = unb64u(publicKey)
  return { kty: 'EC', crv: 'P-256', x: b64u(p.slice(1, 33)), y: b64u(p.slice(33)), ...(d ? { d } : {}) }
}

describe('web push encryption', () => {
  it('matches the worked example in RFC 8291', async () => {
    const asPublic = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
    const privateKey = await crypto.subtle.importKey('jwk', jwk(asPublic, 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])
    const body = await encryptPayload(
      { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
      new TextEncoder().encode('When I grow up, I want to be a watermelon'),
      { publicKey: unb64u(asPublic), privateKey },
      unb64u('DGv6ra1nlYgDCS1FRnbzlw'),
    )
    expect(b64u(body)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    )
  })

  it('signs a VAPID token for the push service that verifies with the app key', async () => {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
    const vapid = vapidFromEnv({ VAPID_PRIVATE_KEY: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)) })!
    const header = await vapidAuth('https://web.push.apple.com/QGuQyavXutnMH8', vapid, Date.UTC(2026, 11, 18))
    const [, token, key] = /^vapid t=(\S+), k=(\S+)$/.exec(header)!
    expect(key).toBe(b64u(new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer)))
    const [head, claims, sig] = token!.split('.')
    expect(JSON.parse(atob(claims!))).toEqual({ aud: 'https://web.push.apple.com', exp: Date.UTC(2026, 11, 18) / 1000 + 12 * 3600, sub: 'mailto:hello@tapcook.app' })
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, unb64u(sig!), new TextEncoder().encode(`${head}.${claims}`))
    expect(ok).toBe(true)
  })

  it('only takes subscriptions on a real push service', () => {
    const keys = { p256dh: b64u(new Uint8Array(65)), auth: b64u(new Uint8Array(16)), tz: 'America/Los_Angeles' }
    expect(parsePushSub({ endpoint: 'https://web.push.apple.com/abc', ...keys }).tz).toBe('America/Los_Angeles')
    expect(() => parsePushSub({ endpoint: 'https://169.254.169.254/latest', ...keys })).toThrow(/push service/)
    expect(() => parsePushSub({ endpoint: 'https://web.push.apple.com/abc', ...keys, tz: 'Mars/Olympus' })).toThrow(/time zone/)
  })
})

describe('freezer reminders', () => {
  // Dinners Monday to Friday of the week of Dec 14, 2026; Friday is the 18th.
  const plan = {
    dinners: [0, 1, 2, 3, 4].map((day) => ({ day, recipeId: `r${day}` })),
    leftovers: [
      { itemId: 'italian-sausage', name: 'Italian sausage', fraction: 0.74, keeping: 'freezer', useBy: '2027-03-14' },
      { itemId: 'chicken-breast', name: 'Chicken breasts, boneless skinless', fraction: 0.17, keeping: 'freezer', useBy: '2027-03-14' },
      { itemId: 'dill', name: 'Dill', fraction: 0.5, keeping: 'fridge', useBy: '2026-12-21' },
    ],
  }
  const vapid = {} as Vapid
  // 8 pm in Los Angeles on Friday, Dec 18 is 4 am UTC on the 19th.
  const la = (day: number, hour: number) => Date.UTC(2026, 11, day, hour + 8)

  async function setup() {
    const sql = openSqlite(':memory:')
    await sql.run('INSERT INTO docs (account_id, key, value, version) VALUES (?, ?, ?, 1)', 'acct', 'plans:2026-12-14', JSON.stringify({ plan }))
    const subs = pushSubsIn(sql)
    await subs.save('acct', { endpoint: 'https://web.push.apple.com/phone', p256dh: 'k', auth: 'a' }, 'America/Los_Angeles')
    const sent: { body: string; url: string }[] = []
    return { sql, subs, sent, send: async (_: unknown, n: { body: string; url: string }) => (sent.push(n), 'sent' as const) }
  }

  it('lists the freezer leftovers once, from 8 pm on the night of the last dinner', async () => {
    const { sql, subs, sent, send } = await setup()
    expect(await sendFreezerReminders(sql, subs, vapid, la(17, 21), send)).toBe(0) // Thursday night
    expect(await sendFreezerReminders(sql, subs, vapid, la(18, 19) + 59 * 60_000, send)).toBe(0) // 7:59 pm Friday
    expect(await sendFreezerReminders(sql, subs, vapid, la(18, 20), send)).toBe(1)
    expect(await sendFreezerReminders(sql, subs, vapid, la(18, 20) + 60_000, send)).toBe(0)
    expect(sent).toEqual([
      {
        title: 'Freeze what’s left',
        body: 'After tonight’s dinner, bag these up with the air pressed out: Italian sausage (about three quarters left), Chicken breasts (a little left).',
        url: '/?tab=grocery&week=2026-12-14&segment=storing',
      },
    ])
  })

  it('forgets a device the push service no longer knows', async () => {
    const { sql, subs } = await setup()
    expect(await sendFreezerReminders(sql, subs, vapid, la(18, 20), async () => 'gone')).toBe(0)
    expect(await subs.all()).toEqual([])
  })
})
