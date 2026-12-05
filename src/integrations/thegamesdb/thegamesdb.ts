import { z } from 'zod'
import { NetworkError, isAllowedImageUrl, type HttpGet } from '../http'

/**
 * TheGamesDB (D-40, ARCHITECTURE.md §3.39): the fanart of a game, for its 16:9 images. Formats
 * from the official spec (api.thegamesdb.net/spec.yaml, read on 2026-12-05). The key goes in the
 * query string (the API takes it nowhere else), so these URLs are never logged; the `pages`
 * links of its answers repeat the key and are never read.
 */
const API = 'https://api.thegamesdb.net'

/** TheGamesDB platform ids (checked on thegamesdb.net/platform.php on 2026-12-05). */
export const THEGAMESDB_PLATFORMS = { pc: 1, ps2: 11, switch: 4971 } as const

/** The platform of a game, by its origin; null searches every platform (a user's own origin). */
export function theGamesDbPlatform(origin: string): number | null {
  switch (origin) {
    case 'steam':
    case 'manual':
      return THEGAMESDB_PLATFORMS.pc
    case 'ps2':
      return THEGAMESDB_PLATFORMS.ps2
    case 'yuzu':
      return THEGAMESDB_PLATFORMS.switch
    default:
      return null
  }
}

/** 403 is both a bad key and the monthly allowance running out: the API does not tell them apart. */
export type TheGamesDbError = 'invalid-key' | 'network' | 'unavailable' | 'invalid-response'
export type TheGamesDbResult<T> = { ok: true; data: T } | { ok: false; error: TheGamesDbError }

const KEY = /^[A-Za-z0-9]{16,128}$/

/** Requests left this month: the monthly allowance plus any extra one. */
export interface TheGamesDbAllowance {
  remaining: number
}

export interface TheGamesDbGame {
  id: number
  name: string
  year: number | null
}

/** One fanart or screenshot; its size is null when TheGamesDB does not know it. */
export interface TheGamesDbImage {
  id: number
  type: 'fanart' | 'screenshot'
  url: string
  thumb: string
  width: number | null
  height: number | null
}

const allowanceSchema = z.object({
  remaining_monthly_allowance: z.number().int().nonnegative(),
  extra_allowance: z.number().int().nonnegative()
})

const searchSchema = z.object({
  data: z.object({ games: z.array(z.unknown()) })
})
const gameSchema = z.object({
  id: z.number().int().positive(),
  game_title: z.string().min(1),
  release_date: z.string().nullish()
})

const imagesSchema = z.object({
  data: z.object({
    base_url: z.object({ original: z.string(), thumb: z.string() }),
    // PHP sends an empty list, not an object, when there are no images.
    images: z.union([z.record(z.string(), z.array(z.unknown())), z.array(z.unknown())])
  })
})
const imageSchema = z.object({
  id: z.number().int().positive(),
  type: z.enum(['fanart', 'screenshot']),
  filename: z.string(),
  resolution: z.string().nullish()
})

/** How many results one search shows. */
const MAX_GAMES = 20
/** Of each type, before the caller keeps the 16:9 ones. */
const MAX_IMAGES = 40

async function call(
  get: HttpGet,
  key: string,
  path: string,
  params: Record<string, string>
): Promise<TheGamesDbResult<unknown>> {
  if (!KEY.test(key)) return { ok: false, error: 'invalid-key' }
  const query = new URLSearchParams({ apikey: key, ...params })
  try {
    const response = await get(`${API}${path}?${query.toString()}`)
    if (response.status === 401 || response.status === 403) {
      return { ok: false, error: 'invalid-key' }
    }
    if (response.status !== 200) return { ok: false, error: 'unavailable' }
    return { ok: true, data: response.json }
  } catch (error) {
    if (error instanceof NetworkError) return { ok: false, error: 'network' }
    throw error
  }
}

/** "Testar conexão": the allowance endpoint checks the key and does not spend it. */
export async function testTheGamesDbKey(
  get: HttpGet,
  key: string
): Promise<TheGamesDbResult<TheGamesDbAllowance>> {
  const result = await call(get, key, '/v1/API/Limit', {})
  if (!result.ok) return result
  const parsed = allowanceSchema.safeParse(result.data)
  if (!parsed.success) return { ok: false, error: 'invalid-response' }
  const { remaining_monthly_allowance: monthly, extra_allowance: extra } = parsed.data
  return { ok: true, data: { remaining: monthly + extra } }
}

/** Name search, on one platform when it is known; the user confirms the match. */
export async function searchTheGamesDb(
  get: HttpGet,
  key: string,
  term: string,
  platform: number | null
): Promise<TheGamesDbResult<TheGamesDbGame[]>> {
  const clean = term.trim()
  if (clean === '') return { ok: true, data: [] }
  const params: Record<string, string> = { name: clean }
  if (platform !== null) params['filter[platform]'] = String(platform)
  const result = await call(get, key, '/v1.1/Games/ByGameName', params)
  if (!result.ok) return result
  const parsed = searchSchema.safeParse(result.data)
  if (!parsed.success) return { ok: false, error: 'invalid-response' }
  return {
    ok: true,
    data: parsed.data.data.games
      // One broken entry does not cost the rest of the list.
      .flatMap((entry) => {
        const game = gameSchema.safeParse(entry)
        return game.success ? [game.data] : []
      })
      .slice(0, MAX_GAMES)
      .map((game) => {
        const year = /^(\d{4})-/.exec(game.release_date ?? '')
        return { id: game.id, name: game.game_title, year: year ? Number(year[1]) : null }
      })
  }
}

/** "1920x1080" → its size; anything else is unknown. */
function parseResolution(resolution: string | null | undefined): [number, number] | null {
  const match = /^([1-9]\d{0,4})x([1-9]\d{0,4})$/.exec(resolution ?? '')
  return match ? [Number(match[1]), Number(match[2])] : null
}

/** A CDN path, relative and plain: it may not climb out of the base or carry a query. */
function imageUrl(base: string, filename: string): string | null {
  if (!/^[A-Za-z0-9_\-./ ]+$/.test(filename) || filename.startsWith('/')) return null
  if (filename.split('/').some((part) => part === '..' || part === '.')) return null
  try {
    const url = new URL(filename, base).href
    return url.startsWith(base) && isAllowedImageUrl(url) ? url : null
  } catch {
    return null
  }
}

/**
 * The fanart and screenshots of one game, in one request, as TheGamesDB lists them; the caller
 * keeps the 16:9 ones.
 */
export async function listTheGamesDbImages(
  get: HttpGet,
  key: string,
  gameId: number
): Promise<TheGamesDbResult<TheGamesDbImage[]>> {
  const result = await call(get, key, '/v1/Games/Images', {
    games_id: String(gameId),
    'filter[type]': 'fanart,screenshot'
  })
  if (!result.ok) return result
  const parsed = imagesSchema.safeParse(result.data)
  if (!parsed.success) return { ok: false, error: 'invalid-response' }
  const { base_url: base, images } = parsed.data.data
  const entries = Array.isArray(images) ? [] : (images[String(gameId)] ?? [])
  return {
    ok: true,
    data: entries
      .flatMap((entry) => {
        const image = imageSchema.safeParse(entry)
        if (!image.success) return []
        const url = imageUrl(base.original, image.data.filename)
        const thumb = imageUrl(base.thumb, image.data.filename)
        if (url === null || thumb === null) return []
        const size = parseResolution(image.data.resolution)
        const { id, type } = image.data
        return [{ id, type, url, thumb, width: size?.[0] ?? null, height: size?.[1] ?? null }]
      })
      .filter(
        (image, index, all) =>
          all.slice(0, index).filter((each) => each.type === image.type).length < MAX_IMAGES
      )
  }
}
