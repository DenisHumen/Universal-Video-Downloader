import type { ResolvedUrl, SiteResolver } from '../types'

/**
 * U (u.co.uk), UKTV's player, formerly UKTV Play.
 *
 * The engine has no extractor for it any more: a link failed as "Unsupported
 * URL", the page scan and the hidden browser found nothing, and the person was
 * told there was no video and offered a bug report. The number at the end of
 * an episode's address is its Brightcove video id, and the page loads
 * Brightcove's player for UKTV's account, so the episode is handed to the
 * engine as that player's address.
 *
 * Checked December 2026: every episode tried is DRM-protected (Widevine), and
 * the engine says so. The app does not get past DRM. What this changes is that
 * the person is told the truth at once - the video is protected and cannot be
 * downloaded - and any episode UKTV serves without DRM downloads.
 */
export const UKTV_EPISODE =
  /^https?:\/\/(?:www\.)?(?:u\.co\.uk|uktvplay\.(?:uktv\.)?co\.uk)\/shows\/[^?#]*?\/(\d{10,16})\/?(?:[?#].*)?$/i

/** UKTV's Brightcove account and the player its pages load, read off an episode page. */
export const UKTV_ACCOUNT = '1242911124001'
export const UKTV_PLAYER = '0RyQs9qPh'

/** The Brightcove player address for a U episode link, or undefined when the link is not one. */
export function uktvPlayerUrl(url: string): string | undefined {
  const m = UKTV_EPISODE.exec(url)
  if (!m) return undefined
  return `https://players.brightcove.net/${UKTV_ACCOUNT}/${UKTV_PLAYER}_default/index.html?videoId=${m[1]}`
}

async function resolveEpisode(url: string): Promise<ResolvedUrl> {
  const player = uktvPlayerUrl(url)
  return player ? { url: player, referer: 'https://u.co.uk/', extractor: 'UKTV' } : { url }
}

export const uktvResolvers: SiteResolver[] = [{ id: 'UKTV', match: UKTV_EPISODE, resolve: resolveEpisode }]
