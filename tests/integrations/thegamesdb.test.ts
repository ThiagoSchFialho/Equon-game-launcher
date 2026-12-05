import { describe, expect, it } from 'vitest'
import { NetworkError, type HttpGet } from '../../src/integrations/http'
import {
  listTheGamesDbImages,
  searchTheGamesDb,
  testTheGamesDbKey,
  theGamesDbPlatform
} from '../../src/integrations/thegamesdb/thegamesdb'

const KEY = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789'
const ORIGINAL = 'https://cdn.thegamesdb.net/images/original/'
const THUMB = 'https://cdn.thegamesdb.net/images/thumb/'

/** Answers every request with one status and body, and keeps the URLs asked. */
function fake(status: number, json: unknown): { get: HttpGet; urls: string[] } {
  const urls: string[] = []
  return {
    urls,
    get: async (url) => {
      urls.push(url)
      return { status, json }
    }
  }
}

// Shapes from the official spec (api.thegamesdb.net/spec.yaml, 2026-12-05).
const ALLOWANCE = {
  remaining_monthly_allowance: 950,
  extra_allowance: 50,
  allowance_refresh_timer: 1
}

describe('TheGamesDB platforms', () => {
  it("searches each origin's own platform; a user's own origin, every platform", () => {
    expect(theGamesDbPlatform('steam')).toBe(1)
    expect(theGamesDbPlatform('manual')).toBe(1)
    expect(theGamesDbPlatform('ps2')).toBe(11)
    expect(theGamesDbPlatform('yuzu')).toBe(4971)
    expect(theGamesDbPlatform('epic')).toBeNull()
  })
})

describe('TheGamesDB key test', () => {
  it('reports what is left this month, extra allowance included', async () => {
    const { get, urls } = fake(200, ALLOWANCE)
    expect(await testTheGamesDbKey(get, KEY)).toEqual({ ok: true, data: { remaining: 1000 } })
    expect(urls[0]).toBe(`https://api.thegamesdb.net/v1/API/Limit?apikey=${KEY}`)
  })

  it('tells a refused key, a missing network and an odd answer apart', async () => {
    expect(await testTheGamesDbKey(fake(403, undefined).get, KEY)).toEqual({
      ok: false,
      error: 'invalid-key'
    })
    expect(await testTheGamesDbKey(fake(401, undefined).get, KEY)).toMatchObject({
      error: 'invalid-key'
    })
    expect(await testTheGamesDbKey(fake(500, undefined).get, KEY)).toMatchObject({
      error: 'unavailable'
    })
    expect(await testTheGamesDbKey(fake(200, { remaining: 'lots' }).get, KEY)).toMatchObject({
      error: 'invalid-response'
    })
    const offline: HttpGet = async () => {
      throw new NetworkError()
    }
    expect(await testTheGamesDbKey(offline, KEY)).toMatchObject({ error: 'network' })
  })

  it('sends nothing with a key that cannot be one', async () => {
    const { get, urls } = fake(200, ALLOWANCE)
    expect(await testTheGamesDbKey(get, 'abc&name=x')).toMatchObject({ error: 'invalid-key' })
    expect(urls).toEqual([])
  })
})

describe('TheGamesDB search', () => {
  it('reads the games, with their year, skipping broken entries', async () => {
    const { get, urls } = fake(200, {
      code: 200,
      data: {
        count: 4,
        games: [
          { id: 53, game_title: 'Sonic the Hedgehog', release_date: '1991-06-23', platform: 18 },
          { id: 54, game_title: 'Sonic CD', release_date: null, platform: 18 },
          { id: 'x', game_title: 'Broken' },
          { id: 55, game_title: '' }
        ]
      }
    })
    expect(await searchTheGamesDb(get, KEY, 'Sonic & Knuckles', 1)).toEqual({
      ok: true,
      data: [
        { id: 53, name: 'Sonic the Hedgehog', year: 1991 },
        { id: 54, name: 'Sonic CD', year: null }
      ]
    })
    const url = new URL(urls[0])
    expect(url.pathname).toBe('/v1.1/Games/ByGameName')
    expect(url.searchParams.get('name')).toBe('Sonic & Knuckles')
    expect(url.searchParams.get('filter[platform]')).toBe('1')
  })

  it('searches every platform when none is known, and nothing for an empty term', async () => {
    const { get, urls } = fake(200, { code: 200, data: { count: 0, games: [] } })
    await searchTheGamesDb(get, KEY, 'Celeste', null)
    expect(new URL(urls[0]).searchParams.has('filter[platform]')).toBe(false)
    expect(await searchTheGamesDb(get, KEY, '  ', 1)).toEqual({ ok: true, data: [] })
    expect(urls).toHaveLength(1)
  })
})

describe('TheGamesDB fanart and screenshots', () => {
  const answer = (images: unknown): unknown => ({
    code: 200,
    data: { count: 1, base_url: { original: ORIGINAL, thumb: THUMB }, images }
  })

  it('builds the CDN addresses and reads each size', async () => {
    const { get, urls } = fake(
      200,
      answer({
        '121': [
          {
            id: 1,
            type: 'fanart',
            side: null,
            filename: 'fanart/121-1.jpg',
            resolution: '1920x1080'
          },
          { id: 2, type: 'fanart', side: null, filename: 'fanart/121-2.jpg', resolution: null },
          { id: 3, type: 'boxart', side: 'front', filename: 'boxart/front/121-1.jpg' },
          { id: 5, type: 'screenshot', filename: 'screenshots/121-1.jpg', resolution: '640x480' }
        ],
        '999': [{ id: 4, type: 'fanart', filename: 'fanart/999-1.jpg', resolution: '1920x1080' }]
      })
    )
    expect(await listTheGamesDbImages(get, KEY, 121)).toEqual({
      ok: true,
      data: [
        {
          id: 1,
          type: 'fanart',
          url: `${ORIGINAL}fanart/121-1.jpg`,
          thumb: `${THUMB}fanart/121-1.jpg`,
          width: 1920,
          height: 1080
        },
        {
          id: 2,
          type: 'fanart',
          url: `${ORIGINAL}fanart/121-2.jpg`,
          thumb: `${THUMB}fanart/121-2.jpg`,
          width: null,
          height: null
        },
        {
          id: 5,
          type: 'screenshot',
          url: `${ORIGINAL}screenshots/121-1.jpg`,
          thumb: `${THUMB}screenshots/121-1.jpg`,
          width: 640,
          height: 480
        }
      ]
    })
    const url = new URL(urls[0])
    expect(url.searchParams.get('games_id')).toBe('121')
    expect(url.searchParams.get('filter[type]')).toBe('fanart,screenshot')
  })

  it('takes no file that leaves the CDN folder or the allowed hosts', async () => {
    const bad = [
      '../x.jpg',
      'fanart/../../x.jpg',
      '/etc/x.jpg',
      'fanart/x.jpg?y=1',
      'https://evil.example/x.jpg'
    ]
    const { get } = fake(
      200,
      answer({
        '121': bad.map((filename, index) => ({ id: index + 1, type: 'fanart', filename }))
      })
    )
    expect(await listTheGamesDbImages(get, KEY, 121)).toEqual({ ok: true, data: [] })
    const elsewhere = fake(200, {
      code: 200,
      data: {
        count: 1,
        base_url: { original: 'https://evil.example/images/', thumb: THUMB },
        images: { '121': [{ id: 1, type: 'fanart', filename: 'fanart/121-1.jpg' }] }
      }
    })
    expect(await listTheGamesDbImages(elsewhere.get, KEY, 121)).toEqual({ ok: true, data: [] })
  })

  it('reads an empty list as no fanart, and an odd answer as a failure', async () => {
    expect(await listTheGamesDbImages(fake(200, answer([])).get, KEY, 121)).toEqual({
      ok: true,
      data: []
    })
    expect(await listTheGamesDbImages(fake(200, { data: null }).get, KEY, 121)).toEqual({
      ok: false,
      error: 'invalid-response'
    })
    expect(await listTheGamesDbImages(fake(403, undefined).get, KEY, 121)).toEqual({
      ok: false,
      error: 'invalid-key'
    })
  })
})
