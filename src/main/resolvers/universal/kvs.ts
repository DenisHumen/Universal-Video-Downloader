import { absoluteUrl, originOf, UA } from '../http'
import type { MediaCandidate } from './candidates'

/*
  Kernel Video Sharing (KVS) is the engine behind a great many tube sites. Its
  player is configured by an object literal handed to `kt_player(...)`, and the
  file address in it is scrambled: `function/0/<url>` with a 32-character hash
  in the path shuffled by a key derived from the page's `license_code`.

  The engine reads this itself, but only when the object is called `flashvars`.
  Sites have started naming it at random (`var td671125ecd = {...}`) and the
  engine then gives up with "Unable to extract flashvars", so every video on
  such a site failed. This reads the object whatever it is called, unscrambles
  the address the way the player does, and offers every quality it lists.
*/

/** The digits the hash is shuffled by, from the page's license code. */
export function kvsLicenseToken(license: string): number[] {
  const digits = license.replace(/\$/g, '')
  if (!/^\d+$/.test(digits)) return []
  const values = [...digits].map(Number)
  const mod = digits.replace(/0/g, '1')
  const center = Math.floor(mod.length / 2)
  const diff = BigInt(mod.slice(0, center + 1)) - BigInt(mod.slice(center))
  const key = String(4n * (diff < 0n ? -diff : diff)).slice(0, center + 1)
  const token: number[] = []
  ;[...key].map(Number).forEach((current, index) => {
    for (let offset = 0; offset < 4; offset++) token.push(((values[index + offset] ?? 0) + current) % 10)
  })
  return token
}

const HASH_LENGTH = 32

/** The real file address behind a KVS `function/0/...` one; any other address as it is. */
export function kvsRealUrl(videoUrl: string, license: string): string | undefined {
  if (!videoUrl.startsWith('function/0/')) return videoUrl
  let url: URL
  try {
    url = new URL(videoUrl.slice('function/0/'.length))
  } catch {
    return undefined
  }
  const parts = url.pathname.split('/')
  const token = kvsLicenseToken(license)
  const hash = parts[3]
  if (!hash || hash.length < HASH_LENGTH || token.length < HASH_LENGTH) return undefined
  const indices = [...Array(HASH_LENGTH).keys()]
  let accum = 0
  for (let src = HASH_LENGTH - 1; src >= 0; src--) {
    accum += token[src]
    const dest = (src + accum) % HASH_LENGTH
    ;[indices[src], indices[dest]] = [indices[dest], indices[src]]
  }
  parts[3] = indices.map((i) => hash[i]).join('') + hash.slice(HASH_LENGTH)
  url.pathname = parts.join('/')
  return url.href
}

/** The player's settings object, whatever variable the page put it in. */
function playerSettings(html: string): Record<string, string> | undefined {
  if (!/\bkt_player\s*\(/.test(html)) return undefined
  for (const m of html.matchAll(/=\s*\{([^{}]*?\blicense_code\s*:[^{}]*)\}/g)) {
    const settings: Record<string, string> = {}
    for (const kv of m[1].matchAll(/([a-z_0-9]+)\s*:\s*(['"])(.*?)\2/gi)) settings[kv[1]] = kv[3]
    if (settings.license_code && settings.video_url) return settings
  }
  return undefined
}

/** The height a quality label names (`720p`, `1080p HD`), if it names one. */
function heightOf(label?: string): number | undefined {
  const m = label?.match(/(\d{3,4})p/i)
  return m ? Number(m[1]) : undefined
}

/** Every file a KVS player on this page would play, best quality first in score. */
export function readKvsPlayer(html: string, base: string): MediaCandidate[] {
  const settings = playerSettings(html)
  if (!settings) return []
  const keys = ['video_url', ...Object.keys(settings).filter((k) => /^video_alt_url\d*$/.test(k)).sort()]
  const out: MediaCandidate[] = []
  keys.forEach((key, index) => {
    const real = kvsRealUrl(settings[key], settings.license_code)
    const url = real && absoluteUrl(real, base)
    if (!url || !/^https?:/i.test(url)) return
    const height = heightOf(settings[`${key}_text`])
    out.push({
      url,
      kind: 'file',
      // Above any other shape the scanner finds: this is what the site's own player plays.
      score: 120 + (height ? Math.min(height, 4320) / 100 : index),
      source: `kvs:${key}`,
      // The files answer 403 without the page as Referer.
      headers: { Referer: base, 'User-Agent': UA, ...(originOf(base) ? { Origin: originOf(base)! } : {}) }
    })
  })
  return out
}
