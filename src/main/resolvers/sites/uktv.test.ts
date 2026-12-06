import { describe, expect, it } from 'vitest'
import { classifyYtdlpError } from '../../services/options'
import { isReportable } from '@shared/report'
import { resolveUrl } from '../index'
import { UKTV_EPISODE, uktvPlayerUrl } from './uktv'

/*
  A user's report: a u.co.uk episode failed as "Unsupported URL", with nothing
  found by the page scan or the hidden browser, and a report was offered. The
  engine has no UKTV extractor now; the address ends in the episode's Brightcove
  id, so the Brightcove player is where it goes. Every episode tried in December
  2026 is DRM-protected, and the engine says so: that must read as DRM, not as
  "no video here", and must not ask for a report.
*/
const EPISODE =
  'https://u.co.uk/shows/pete-wicks-for-dogs-sake/series-4/episode-1/6404959958112?loginComplete=true&autoplaying=true'
const PLAYER = 'https://players.brightcove.net/1242911124001/0RyQs9qPh_default/index.html?videoId=6404959958112'

describe('a U episode link', () => {
  it('goes to UKTV’s Brightcove player, whatever the address carries after the id', () => {
    expect(uktvPlayerUrl(EPISODE)).toBe(PLAYER)
    expect(uktvPlayerUrl('https://u.co.uk/shows/pete-wicks-for-dogs-sake/series-4/episode-1/6404959958112')).toBe(PLAYER)
    expect(uktvPlayerUrl('https://www.u.co.uk/shows/x/series-1/episode-2/6404958088112/#top')).toBe(
      'https://players.brightcove.net/1242911124001/0RyQs9qPh_default/index.html?videoId=6404958088112'
    )
  })

  it('still knows the old UKTV Play addresses', () => {
    expect(uktvPlayerUrl('https://uktvplay.uktv.co.uk/shows/x/series-1/episode-1/6404958688112')).toContain(
      'videoId=6404958688112'
    )
    expect(uktvPlayerUrl('https://uktvplay.co.uk/shows/x/watch-online/6404958688112')).toContain('videoId=6404958688112')
  })

  it('leaves alone what is not an episode', () => {
    expect(UKTV_EPISODE.test('https://u.co.uk/shows/pete-wicks-for-dogs-sake')).toBe(false)
    expect(UKTV_EPISODE.test('https://u.co.uk/')).toBe(false)
    expect(UKTV_EPISODE.test('https://example.com/shows/x/6404958688112')).toBe(false)
    expect(uktvPlayerUrl('https://u.co.uk/shows/x/series-1')).toBeUndefined()
  })

  it('is resolved by the app to the player, labelled as UKTV', async () => {
    const resolved = await resolveUrl(EPISODE)
    expect(resolved.url).toBe(PLAYER)
    expect(resolved.extractor).toBe('UKTV')
  })

  it('reads the engine’s refusal as DRM, which offers no report', () => {
    const out = classifyYtdlpError('ERROR: [brightcove:new] 6404959958112: This video is DRM protected', true)
    expect(out.code).toBe('drm')
    expect(isReportable(out.code)).toBe(false)
  })
})
