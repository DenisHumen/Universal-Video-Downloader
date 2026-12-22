import { describe, expect, it } from 'vitest'
import { kvsLicenseToken, kvsRealUrl, readKvsPlayer } from './kvs'
import { extractFromHtml, scrapeStatic, withVideoSlash } from './static'

// Made-up license and hash; the expected address comes from the same
// algorithm checked against a real KVS server, which served the file it named.
const LICENSE = '$503218917064289'
const SCRAMBLED =
  'function/0/https://example.test/get_file/7/0123456789abcdef0123456789abcdefXYZ/1000/1234/1234.mp4/'
const REAL = 'https://example.test/get_file/7/9876042fde39cd5bf2c081e136b4aa75XYZ/1000/1234/1234.mp4/'

/*
  December 2026: a KVS site named the player's settings object at random
  (`var td671125ecd = {...}`) and the engine, which looks for `flashvars`,
  failed every video on it with "Unable to extract flashvars".
*/
const page = (settings: string): string =>
  `<div id="kt_player"></div><script>var td671125ecd = { video_id: '1234', ${settings} preview_url: 'https://example.test/p.jpg' };
  window['player_obj'] = kt_player('kt_player', 'https://example.test/player/kt_player.swf', '100%', '100%', td671125ecd);</script>`

describe('KVS file addresses', () => {
  it('unscrambles the hash the way the player does', () => {
    expect(kvsLicenseToken(LICENSE)).toHaveLength(32)
    expect(kvsRealUrl(SCRAMBLED, LICENSE)).toBe(REAL)
  })

  it('leaves a plain address alone and refuses one it cannot read', () => {
    expect(kvsRealUrl('https://example.test/a.mp4', LICENSE)).toBe('https://example.test/a.mp4')
    expect(kvsRealUrl('function/0/https://example.test/get_file/7/short/a.mp4', LICENSE)).toBeUndefined()
    expect(kvsRealUrl(SCRAMBLED, 'not-a-license')).toBeUndefined()
  })
})

describe('a KVS player on the page', () => {
  it('is found whatever its settings object is called, with every quality and the page as Referer', () => {
    const html = page(
      `license_code: '${LICENSE}', video_url: '${SCRAMBLED}', video_url_text: '480p', video_alt_url: '${SCRAMBLED.replace('1234.mp4', '1234_720p.mp4')}', video_alt_url_text: '720p',`
    )
    const found = readKvsPlayer(html, 'https://example.test/video/1234/a-title/')
    expect(found.map((c) => c.url)).toEqual([REAL, REAL.replace('1234.mp4', '1234_720p.mp4')])
    expect(found[1].score).toBeGreaterThan(found[0].score)
    expect(found[0].headers?.Referer).toBe('https://example.test/video/1234/a-title/')

    // And the scanner puts it first, though the address ends in a slash.
    const scan = extractFromHtml(html, 'https://example.test/video/1234/a-title/')
    expect(scan.candidates[0].url).toBe(REAL.replace('1234.mp4', '1234_720p.mp4'))
    expect(scan.candidates[0].kind).toBe('file')
  })

  it('needs both the player and a license', () => {
    expect(readKvsPlayer(`var a = { license_code: '${LICENSE}', video_url: '${SCRAMBLED}' };`, 'https://example.test/')).toEqual([])
    expect(readKvsPlayer(page(`video_url: '${SCRAMBLED}',`), 'https://example.test/')).toEqual([])
  })
})

describe('the trailing slash on a video address', () => {
  it('is added only to a /video/<id>/<slug> address without one', () => {
    expect(withVideoSlash('https://www.example.test/video/367375/a-title')).toBe(
      'https://www.example.test/video/367375/a-title/'
    )
    expect(withVideoSlash('https://example.test/videos/1/a?x=1')).toBe('https://example.test/videos/1/a/?x=1')
    expect(withVideoSlash('https://example.test/video/367375/a-title/')).toBeUndefined()
    expect(withVideoSlash('https://example.test/watch/367375/a-title')).toBeUndefined()
    expect(withVideoSlash('not a url')).toBeUndefined()
  })

  it('is tried when the page without it has no video, as the site answers there', async () => {
    const asked: string[] = []
    const scan = await scrapeStatic('https://example.test/video/1234/a-title', async (url) => {
      asked.push(url)
      return url.endsWith('/')
        ? page(`license_code: '${LICENSE}', video_url: '${SCRAMBLED}',`)
        : '<html><title>Home</title></html>'
    })
    expect(asked).toEqual(['https://example.test/video/1234/a-title', 'https://example.test/video/1234/a-title/'])
    expect(scan.candidates[0].url).toBe(REAL)
  })
})
