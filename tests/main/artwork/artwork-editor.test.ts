import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createArtworkRepository,
  createGameRepository,
  createUnitOfWork,
  type SqliteDatabase
} from '../../../src/infrastructure/persistence'
import type { IgdbGameData } from '../../../src/integrations/igdb/games'
import type { IgdbResult } from '../../../src/integrations/igdb/igdb'
import {
  createArtworkEditor,
  type ArtworkEditor,
  type ArtworkEditorDeps
} from '../../../src/main/artwork/artwork-editor'
import { createTestDb } from '../../helpers/db'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])
const KEY = 'ABCDEF0123456789ABCDEF0123456789'
const IGDB = 'https://images.igdb.com/igdb/image/upload/t_1080p'
const GRID = 'https://cdn2.steamgriddb.com'

const igdbData: IgdbGameData = {
  name: 'Balatro',
  summary: null,
  releaseDate: null,
  developer: null,
  genres: [],
  requiredAge: null,
  cover: { imageId: 'cov', width: 810, height: 1080 },
  artworks: [{ imageId: 'art', width: 1920, height: 1080 }],
  screenshots: [],
  logos: []
}

let dir: string
let db: SqliteDatabase
let editor: ArtworkEditor
let size: { width: number; height: number }
/** When set, JPEGs measure this and PNGs `size`, to give images different proportions. */
let jpgSize: { width: number; height: number } | null
let gridKey: string | null
let theGamesDbKey: string | null
let json: unknown
let igdbAnswer: IgdbResult<IgdbGameData | null>
let igdbAsked: string[]
let downloads: Map<string, Uint8Array>
let getBytes: ReturnType<typeof vi.fn<ArtworkEditorDeps['getBytes']>>
let libraryChanged: number
let requested: string[]
let manualId: number
let steamId: number

const artwork = (): ReturnType<typeof createArtworkRepository> => createArtworkRepository(db)

const build = (cacheDir: string): ArtworkEditor =>
  createArtworkEditor({
    games: createGameRepository(db),
    artwork: artwork(),
    uow: createUnitOfWork(db),
    get: async (url) => {
      requested.push(url)
      return { status: 200, json }
    },
    getBytes,
    gridKey: () => gridKey,
    theGamesDbKey: () => theGamesDbKey,
    igdbGame: async (id) => {
      igdbAsked.push(`game:${id}`)
      return igdbAnswer
    },
    igdbSteamGame: async (appId) => {
      igdbAsked.push(`steam:${appId}`)
      return igdbAnswer
    },
    cacheDir,
    decode: (bytes) => (bytes[0] === JPG[0] && jpgSize ? jpgSize : size),
    clock: { now: () => new Date('2026-11-05T12:00:00Z') },
    onLibraryChanged: () => {
      libraryChanged += 1
    }
  })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'equon-editor-'))
  db = createTestDb()
  size = { width: 1920, height: 1080 }
  jpgSize = null
  gridKey = KEY
  theGamesDbKey = KEY
  json = undefined
  igdbAnswer = { ok: true, data: igdbData }
  igdbAsked = []
  downloads = new Map()
  getBytes = vi.fn<ArtworkEditorDeps['getBytes']>(async (url) => downloads.get(url) ?? null)
  libraryChanged = 0
  requested = []
  manualId = createGameRepository(db).create({ origin: 'manual', title: 'Hollow' }).id
  steamId = createGameRepository(db).upsertSteamGame({ steamAppId: 620, title: 'Portal 2' }).id
  editor = build(join(dir, 'cache'))
  editor.begin(manualId)
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

const localImage = (name = 'bg.png', bytes: Buffer = PNG): string => {
  const path = join(dir, name)
  writeFileSync(path, bytes)
  return path
}

describe('art editor: nothing changes until saved', () => {
  it('keeps a chosen file in memory, previews it, and writes it only on save', () => {
    const result = editor.fromFile(manualId, 'background', localImage())
    expect(result).toEqual({ ok: true, data: { version: 1 } })
    expect(editor.draftImage('background')).toMatchObject({ mime: 'image/png' })
    expect(artwork().get(manualId, 'background')).toBeNull()
    expect(existsSync(join(dir, 'cache', String(manualId)))).toBe(false)

    expect(editor.save(manualId, [])).toEqual({ ok: true, data: null })
    expect(artwork().get(manualId, 'background')).toMatchObject({
      source: 'user',
      sourceUrl: null,
      userSelected: true,
      width: 1920,
      fetchedAt: '2026-11-05T12:00:00Z'
    })
    expect(readFileSync(join(dir, 'cache', String(manualId), 'background.png'))).toEqual(PNG)
    expect(libraryChanged).toBe(1)
    expect(editor.draftImage('background')).toBeNull()
  })

  it('drops everything when the screen is left', () => {
    editor.fromFile(manualId, 'background', localImage())
    editor.end()
    expect(editor.draftImage('background')).toBeNull()
    expect(editor.save(manualId, [])).toEqual({ ok: false, error: { code: 'not-found' } })
    expect(artwork().get(manualId, 'background')).toBeNull()
  })

  it('tells each preview apart', () => {
    size = { width: 1920, height: 1080 }
    const first = editor.fromFile(manualId, 'background', localImage())
    const second = editor.fromFile(manualId, 'background', localImage('other.jpg', JPG))
    expect(first.ok && second.ok && second.data.version > first.data.version).toBe(true)
    expect(editor.draftImage('background')).toMatchObject({ mime: 'image/jpeg' })
  })

  it('validates a file like any other art', () => {
    size = { width: 1000, height: 1000 }
    expect(editor.fromFile(manualId, 'cover_portrait', localImage())).toEqual({
      ok: false,
      error: { code: 'wrong-proportion' }
    })
    expect(editor.fromFile(manualId, 'cover_square', localImage())).toMatchObject({ ok: true })
    // The wide images take any proportion, shown whole (D-41).
    expect(editor.fromFile(manualId, 'background', localImage())).toMatchObject({ ok: true })
    expect(editor.fromFile(manualId, 'logo', localImage('notes.txt', Buffer.from('x')))).toEqual({
      ok: false,
      error: { code: 'unsupported-type' }
    })
    expect(editor.fromFile(manualId, 'logo', 'relative\\logo.png')).toEqual({
      ok: false,
      error: { code: 'unsupported-type' }
    })
    expect(editor.fromFile(manualId, 'logo', join(dir, 'missing.png'))).toEqual({
      ok: false,
      error: { code: 'unreadable' }
    })
  })

  it('ignores a download that ends after the user left', async () => {
    downloads.set(`${IGDB}/art.jpg`, PNG)
    const pending = editor.fromIgdb(manualId, 'background', 7)
    editor.end()
    expect(await pending).toEqual({ ok: false, error: { code: 'not-found' } })
    expect(editor.draftImage('background')).toBeNull()
  })

  it('keeps what is pending and the database as they were when the disk fails', () => {
    const blocked = join(dir, 'blocked')
    writeFileSync(blocked, 'a file where the cache folder should be')
    const denied = build(blocked)
    denied.begin(manualId)
    denied.fromFile(manualId, 'background', localImage())
    expect(denied.save(manualId, [])).toEqual({ ok: false, error: { code: 'storage-failed' } })
    expect(artwork().get(manualId, 'background')).toBeNull()
    expect(denied.draftImage('background')).not.toBeNull()
    expect(libraryChanged).toBe(0)
  })
})

describe('art editor: removing', () => {
  it('removes the row and the file together, and the mark keeps it away', () => {
    editor.fromFile(manualId, 'background', localImage())
    editor.save(manualId, [])
    const file = join(dir, 'cache', String(manualId), 'background.png')
    expect(existsSync(file)).toBe(true)

    editor.begin(manualId)
    expect(editor.save(manualId, ['background'])).toEqual({ ok: true, data: null })
    expect(artwork().get(manualId, 'background')).toBeNull()
    expect(existsSync(file)).toBe(false)
    expect(artwork().listRemoved().get(manualId)).toEqual(['background'])
  })

  it('removal wins over an image chosen for the same kind', () => {
    editor.fromFile(manualId, 'background', localImage())
    editor.save(manualId, ['background'])
    expect(artwork().get(manualId, 'background')).toBeNull()
  })

  it('choosing another image later clears the mark', () => {
    editor.save(manualId, ['background'])
    editor.begin(manualId)
    editor.fromFile(manualId, 'background', localImage())
    editor.save(manualId, [])
    expect(artwork().get(manualId, 'background')).toMatchObject({ userSelected: true })
    expect(artwork().listRemoved().get(manualId)).toBeUndefined()
  })

  it('removes the launch image alone, leaving the background it falls back to', () => {
    editor.fromFile(manualId, 'background', localImage())
    editor.fromFile(manualId, 'launch', localImage())
    editor.save(manualId, [])
    editor.begin(manualId)
    expect(editor.save(manualId, ['launch'])).toEqual({ ok: true, data: null })
    expect(artwork().get(manualId, 'launch')).toBeNull()
    expect(artwork().get(manualId, 'background')).not.toBeNull()
    expect(existsSync(join(dir, 'cache', String(manualId), 'background.png'))).toBe(true)
  })

  it('saves and removes different kinds in one go', () => {
    editor.fromFile(manualId, 'background', localImage())
    editor.save(manualId, ['logo'])
    expect(artwork().get(manualId, 'background')).not.toBeNull()
    expect(artwork().listRemoved().get(manualId)).toEqual(['logo'])
  })
})

describe('art editor: IGDB', () => {
  it('finds a Steam game by its App ID and uses the image of that kind', async () => {
    editor.begin(steamId)
    size = { width: 810, height: 1080 }
    downloads.set(`${IGDB}/cov.jpg`, JPG)
    expect(await editor.fromIgdb(steamId, 'cover_portrait', null)).toMatchObject({ ok: true })
    expect(igdbAsked).toEqual(['steam:620'])
    editor.save(steamId, [])
    expect(artwork().get(steamId, 'cover_portrait')).toMatchObject({
      source: 'igdb',
      sourceUrl: `${IGDB}/cov.jpg`,
      userSelected: true
    })
  })

  it('uses the game the user confirmed', async () => {
    downloads.set(`${IGDB}/art.jpg`, JPG)
    expect(await editor.fromIgdb(manualId, 'background', 7)).toMatchObject({ ok: true })
    expect(igdbAsked).toEqual(['game:7'])
  })

  it('gives the launch image the same IGDB image as the background, kept apart from it', async () => {
    downloads.set(`${IGDB}/art.jpg`, JPG)
    expect(await editor.fromIgdb(manualId, 'launch', 7)).toMatchObject({ ok: true })
    editor.save(manualId, [])
    expect(artwork().get(manualId, 'launch')).toMatchObject({
      source: 'igdb',
      sourceUrl: `${IGDB}/art.jpg`,
      userSelected: true
    })
    expect(artwork().get(manualId, 'background')).toBeNull()
  })

  it('explains what cannot be done', async () => {
    expect(await editor.fromIgdb(manualId, 'background', null)).toEqual({
      ok: false,
      error: { code: 'not-found' }
    })
    expect(await editor.fromIgdb(manualId, 'cover_square', 7)).toEqual({
      ok: false,
      error: { code: 'no-image' }
    })
    expect(await editor.fromIgdb(manualId, 'logo', 7)).toEqual({
      ok: false,
      error: { code: 'no-image' }
    })
    expect(await editor.fromIgdb(manualId, 'background', 7)).toEqual({
      ok: false,
      error: { code: 'download-failed' }
    })
    igdbAnswer = { ok: true, data: null }
    expect(await editor.fromIgdb(manualId, 'background', 7)).toEqual({
      ok: false,
      error: { code: 'not-found' }
    })
    igdbAnswer = { ok: false, error: 'not-configured' }
    expect(await editor.fromIgdb(manualId, 'background', 7)).toEqual({
      ok: false,
      error: { code: 'not-configured' }
    })
  })
})

describe('art editor: SteamGridDB gallery', () => {
  const listed = (id: number, extra: object = {}): object => ({
    id,
    url: `${GRID}/grid/${id}.png`,
    thumb: `${GRID}/thumb/${id}.jpg`,
    width: 600,
    height: 900,
    score: 0,
    ...extra
  })

  it('lists images best voted first, and hands out no address', async () => {
    json = {
      success: true,
      data: [
        listed(1, { score: 1 }),
        listed(2, { score: 9 }),
        listed(3, { nsfw: true }),
        listed(4, { humor: true }),
        listed(5, { url: 'https://evil.example/x.png' }),
        listed(6, { thumb: 'http://cdn2.steamgriddb.com/x.jpg' }),
        { id: 'broken' }
      ]
    }
    const result = await editor.gridAssets(manualId, 'cover_portrait', 77)
    expect(result).toEqual({
      ok: true,
      data: [
        { id: 2, width: 600, height: 900 },
        { id: 1, width: 600, height: 900 }
      ]
    })
    expect(requested[0]).toContain('/grids/game/77?dimensions=600x900')
  })

  it('goes by App ID for a Steam game, and lists logos from their endpoint', async () => {
    editor.begin(steamId)
    json = { success: true, data: [] }
    await editor.gridAssets(steamId, 'logo', null)
    expect(requested[0]).toContain('/logos/steam/620?')
  })

  it('caps the list', async () => {
    json = {
      success: true,
      data: Array.from({ length: 60 }, (_, index) => listed(index + 1))
    }
    const result = await editor.gridAssets(manualId, 'cover_portrait', 77)
    expect(result.ok && result.data).toHaveLength(40)
  })

  it('explains what cannot be done', async () => {
    expect(await editor.gridAssets(manualId, 'background', 77)).toEqual({
      ok: false,
      error: { code: 'no-image' }
    })
    expect(await editor.gridAssets(manualId, 'logo', null)).toEqual({
      ok: false,
      error: { code: 'not-found' }
    })
    json = { nope: true }
    expect(await editor.gridAssets(manualId, 'logo', 77)).toEqual({
      ok: false,
      error: { code: 'invalid-response' }
    })
    gridKey = null
    expect(await editor.gridAssets(manualId, 'logo', 77)).toEqual({
      ok: false,
      error: { code: 'not-configured' }
    })
  })

  it('downloads only an image it listed', async () => {
    json = { success: true, data: [listed(2)] }
    await editor.gridAssets(manualId, 'cover_portrait', 77)
    size = { width: 600, height: 900 }
    downloads.set(`${GRID}/grid/2.png`, PNG)

    expect(await editor.fromGrid(manualId, 'cover_portrait', 99)).toEqual({
      ok: false,
      error: { code: 'not-found' }
    })
    expect(await editor.fromGrid(manualId, 'cover_portrait', 2)).toMatchObject({ ok: true })
    editor.save(manualId, [])
    expect(artwork().get(manualId, 'cover_portrait')).toMatchObject({
      source: 'steamgriddb',
      sourceUrl: `${GRID}/grid/2.png`,
      userSelected: true
    })
  })

  it('serves thumbnails it listed, once each, with their real type', async () => {
    json = { success: true, data: [listed(2), listed(3)] }
    await editor.gridAssets(manualId, 'cover_portrait', 77)
    downloads.set(`${GRID}/thumb/2.jpg`, JPG)
    downloads.set(`${GRID}/thumb/3.jpg`, Buffer.from('<html>not an image</html>'))

    expect(await editor.gridThumbnail(2)).toMatchObject({ mime: 'image/jpeg' })
    await editor.gridThumbnail(2)
    expect(getBytes).toHaveBeenCalledTimes(1)
    expect(await editor.gridThumbnail(3)).toBeNull()
    expect(await editor.gridThumbnail(99)).toBeNull()
    expect(getBytes).toHaveBeenCalledTimes(2)

    editor.end()
    expect(await editor.gridThumbnail(2)).toBeNull()
  })
})

describe('art editor: Steam gallery', () => {
  const ASSETS = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/620'
  const RAW = `${ASSETS}/page_bg_raw.jpg`
  const FULL = `${ASSETS}/ss_a.1920x1080.jpg`
  const THUMB = `${ASSETS}/ss_a.600x338.jpg`

  beforeEach(() => {
    json = {
      '620': {
        success: true,
        data: {
          background_raw: RAW,
          screenshots: [{ path_full: FULL, path_thumbnail: THUMB }]
        }
      }
    }
    downloads.set(RAW, PNG)
    downloads.set(THUMB, JPG)
    editor.begin(steamId)
  })

  it('lists every image, whatever its proportion, downloading none of them (D-41)', async () => {
    jpgSize = { width: 451, height: 338 }
    expect(await editor.steamChoices(steamId)).toEqual({
      ok: true,
      data: [
        { id: 1, store: true },
        { id: 2, store: false }
      ]
    })
    expect(getBytes).not.toHaveBeenCalled()
  })

  it('has an empty list when Steam has no images, which is not a failure', async () => {
    json = { '620': { success: true, data: {} } }
    expect(await editor.steamChoices(steamId)).toEqual({ ok: true, data: [] })
  })

  it('never gives one id to two images: the browser may keep an image by its address', async () => {
    const OTHER = `${ASSETS}/other.jpg`
    const ids = async (gameId: number): Promise<number[]> => {
      const result = await editor.steamChoices(gameId)
      return result.ok ? result.data.map((choice) => choice.id) : []
    }
    const first = await ids(steamId)
    expect(first).toHaveLength(2)

    // Another game, right after: its thumbnails must have addresses of their own.
    const otherId = createGameRepository(db).upsertSteamGame({
      steamAppId: 400,
      title: 'Portal'
    }).id
    json = {
      '400': { success: true, data: { screenshots: [{ path_full: OTHER, path_thumbnail: OTHER }] } }
    }
    downloads.set(OTHER, PNG)
    editor.begin(otherId)
    const second = await ids(otherId)
    expect(second).toHaveLength(1)
    expect(first).not.toContain(second[0])

    // An old address does not serve the new game, and the new one serves its own image.
    expect(await editor.steamThumbnail(first[0])).toBeNull()
    expect((await editor.steamThumbnail(second[0]))?.mime).toBe('image/png')

    // Opening the same gallery again is new as well.
    expect(second).not.toContain((await ids(otherId))[0])
  })

  it('lists ids only: the addresses stay in main', async () => {
    const result = await editor.steamChoices(steamId)
    expect(result).toEqual({
      ok: true,
      data: [
        { id: 1, store: true },
        { id: 2, store: false }
      ]
    })
    expect(JSON.stringify(result)).not.toContain('steamstatic')
    expect(requested[0]).toContain('appids=620')
  })

  it('has nothing for a game that is not from Steam', async () => {
    editor.begin(manualId)
    expect(await editor.steamChoices(manualId)).toEqual({
      ok: false,
      error: { code: 'not-found' }
    })
    expect(requested).toEqual([])
  })

  it('keeps the choice in memory, and saves it as chosen by the user from Steam', async () => {
    downloads.set(FULL, PNG)
    await editor.steamChoices(steamId)
    expect(await editor.fromSteam(steamId, 'background', 2)).toMatchObject({ ok: true })
    expect(artwork().get(steamId, 'background')).toBeNull()
    expect(editor.draftImage('background')?.mime).toBe('image/png')

    expect(editor.save(steamId, [])).toEqual({ ok: true, data: null })
    expect(artwork().get(steamId, 'background')).toMatchObject({
      source: 'steam',
      sourceUrl: FULL,
      userSelected: true
    })
  })

  it('fills the launch image from the same gallery', async () => {
    downloads.set(FULL, PNG)
    await editor.steamChoices(steamId)
    expect(await editor.fromSteam(steamId, 'launch', 2)).toMatchObject({ ok: true })
    editor.save(steamId, [])
    expect(artwork().get(steamId, 'launch')).toMatchObject({ source: 'steam', sourceUrl: FULL })
    expect(artwork().get(steamId, 'background')).toBeNull()
  })

  it('takes an image of any proportion, and refuses one it never listed', async () => {
    downloads.set(FULL, PNG)
    await editor.steamChoices(steamId)
    size = { width: 1024, height: 768 }
    expect(await editor.fromSteam(steamId, 'background', 2)).toMatchObject({ ok: true })
    expect(await editor.fromSteam(steamId, 'background', 99)).toEqual({
      ok: false,
      error: { code: 'not-found' }
    })
  })

  it('reports a failed download', async () => {
    await editor.steamChoices(steamId)
    expect(await editor.fromSteam(steamId, 'background', 2)).toEqual({
      ok: false,
      error: { code: 'download-failed' }
    })
  })

  it('downloads each thumbnail once, when it is shown', async () => {
    await editor.steamChoices(steamId)
    expect((await editor.steamThumbnail(2))?.mime).toBe('image/jpeg')
    await editor.steamThumbnail(2)
    expect(getBytes).toHaveBeenCalledTimes(1)
    expect(getBytes).toHaveBeenCalledWith(THUMB)
    expect(await editor.steamThumbnail(99)).toBeNull()

    editor.end()
    expect(await editor.steamThumbnail(2)).toBeNull()
  })

  it('offers no more than 40 images', async () => {
    json = {
      '620': {
        success: true,
        data: {
          screenshots: Array.from({ length: 60 }, (_, i) => ({
            path_full: `${ASSETS}/ss_${i}.jpg`
          }))
        }
      }
    }
    getBytes.mockResolvedValue(PNG)
    const result = await editor.steamChoices(steamId)
    expect(result.ok && result.data.length).toBe(40)
  })

  it('ignores the answer when the user already left the screen', async () => {
    const pending = editor.steamChoices(steamId)
    editor.end()
    expect(await pending).toEqual({ ok: false, error: { code: 'not-found' } })
  })
})

describe('art editor: TheGamesDB gallery (D-40)', () => {
  const ORIGINAL = 'https://cdn.thegamesdb.net/images/original/'
  const THUMB = 'https://cdn.thegamesdb.net/images/thumb/'
  const fanart = (id: number, resolution: string | null): object => ({
    id,
    type: 'fanart',
    side: null,
    filename: `fanart/77-${id}.jpg`,
    resolution
  })
  const images = (entries: object[]): object => ({
    code: 200,
    status: 'Success',
    remaining_monthly_allowance: 900,
    extra_allowance: 0,
    data: {
      count: entries.length,
      base_url: { original: ORIGINAL, thumb: THUMB, small: '', medium: '', large: '' },
      images: { '77': entries }
    }
  })

  it('searches on the platform of the game, and asks once per term in a visit', async () => {
    json = {
      code: 200,
      data: {
        count: 1,
        games: [{ id: 77, game_title: 'Hollow Knight', release_date: '2017-02-24', platform: 1 }]
      },
      pages: { current: `https://api.thegamesdb.net/v1.1/Games/ByGameName?apikey=${KEY}` }
    }
    const result = await editor.theGamesDbSearch(manualId, ' Hollow ')
    expect(result).toEqual({ ok: true, data: [{ id: 77, name: 'Hollow Knight', year: 2017 }] })
    expect(JSON.stringify(result)).not.toContain(KEY)
    const url = new URL(requested[0])
    expect(url.searchParams.get('name')).toBe('Hollow')
    expect(url.searchParams.get('filter[platform]')).toBe('1')
    await editor.theGamesDbSearch(manualId, 'Hollow')
    expect(requested).toHaveLength(1)
  })

  it('looks for a PlayStation 2 game among PlayStation 2 games', async () => {
    const ps2 = createGameRepository(db).create({ origin: 'ps2', title: 'God of War' }).id
    editor.begin(ps2)
    json = { code: 200, data: { count: 0, games: [] } }
    expect(await editor.theGamesDbSearch(ps2, 'God of War')).toEqual({ ok: true, data: [] })
    expect(new URL(requested[0]).searchParams.get('filter[platform]')).toBe('11')
  })

  it('needs the key, and asks again after a failure', async () => {
    theGamesDbKey = null
    expect(await editor.theGamesDbSearch(manualId, 'Hollow')).toEqual({
      ok: false,
      error: { code: 'not-configured' }
    })
    expect(await editor.theGamesDbImages(manualId, 77)).toEqual({
      ok: false,
      error: { code: 'not-configured' }
    })
    expect(requested).toEqual([])
    theGamesDbKey = KEY
    json = { code: 500 }
    expect(await editor.theGamesDbSearch(manualId, 'Hollow')).toMatchObject({ ok: false })
    json = { code: 200, data: { count: 0, games: [] } }
    expect(await editor.theGamesDbSearch(manualId, 'Hollow')).toEqual({ ok: true, data: [] })
    expect(requested).toHaveLength(2)
  })

  it('lists every fanart, of any proportion, downloading none of them (D-41)', async () => {
    json = images([
      fanart(1, '1920x1080'),
      fanart(2, '1024x768'),
      fanart(3, null),
      { id: 5, type: 'fanart', filename: '../../x.jpg', resolution: '1920x1080' },
      { id: 'broken' }
    ])
    const result = await editor.theGamesDbImages(manualId, 77)
    expect(result).toEqual({
      ok: true,
      data: [
        { id: 1, screenshot: false, width: 1920, height: 1080 },
        { id: 2, screenshot: false, width: 1024, height: 768 },
        { id: 3, screenshot: false, width: null, height: null }
      ]
    })
    const url = new URL(requested[0])
    expect(url.pathname).toBe('/v1/Games/Images')
    expect(url.searchParams.get('games_id')).toBe('77')
    expect(url.searchParams.get('filter[type]')).toBe('fanart,screenshot')
    expect(getBytes).not.toHaveBeenCalled()
    downloads.set(`${THUMB}fanart/77-3.jpg`, PNG)
    expect(await editor.theGamesDbThumbnail(3)).toMatchObject({ mime: 'image/png' })
    expect(await editor.theGamesDbThumbnail(5)).toBeNull()
    // A second wide image of the same game asks TheGamesDB nothing new.
    await editor.theGamesDbImages(manualId, 77)
    expect(requested).toHaveLength(1)
  })

  it('downloads the original of an image it listed, saved as from TheGamesDB', async () => {
    json = images([fanart(1, '1920x1080')])
    downloads.set(`${ORIGINAL}fanart/77-1.jpg`, JPG)
    await editor.theGamesDbImages(manualId, 77)
    expect(await editor.fromTheGamesDb(manualId, 'home', 9)).toEqual({
      ok: false,
      error: { code: 'not-found' }
    })
    expect(await editor.fromTheGamesDb(manualId, 'home', 1)).toMatchObject({ ok: true })
    expect(editor.save(manualId, [])).toEqual({ ok: true, data: null })
    expect(artwork().get(manualId, 'home')).toMatchObject({
      source: 'thegamesdb',
      sourceUrl: `${ORIGINAL}fanart/77-1.jpg`,
      userSelected: true
    })
  })

  it('adds up to 3 screenshots after the fanart, from the same request', async () => {
    const shot = (id: number, resolution: string): object => ({
      id,
      type: 'screenshot',
      filename: `screenshots/77-${id}.jpg`,
      resolution
    })
    json = images([
      shot(10, '1920x1080'),
      shot(11, '640x480'),
      shot(12, '1280x720'),
      shot(13, '1920x1080'),
      shot(14, '1920x1080'),
      fanart(1, '1920x1080')
    ])
    expect(await editor.theGamesDbImages(manualId, 77)).toEqual({
      ok: true,
      data: [
        { id: 1, screenshot: false, width: 1920, height: 1080 },
        { id: 10, screenshot: true, width: 1920, height: 1080 },
        { id: 11, screenshot: true, width: 640, height: 480 },
        { id: 12, screenshot: true, width: 1280, height: 720 }
      ]
    })
    expect(requested).toHaveLength(1)
    downloads.set(`${ORIGINAL}screenshots/77-11.jpg`, PNG)
    expect(await editor.fromTheGamesDb(manualId, 'background', 11)).toMatchObject({ ok: true })
    expect(await editor.fromTheGamesDb(manualId, 'background', 13)).toEqual({
      ok: false,
      error: { code: 'not-found' }
    })
  })

  it('has an empty list for a game with no fanart', async () => {
    json = {
      code: 200,
      data: { count: 0, base_url: { original: ORIGINAL, thumb: THUMB }, images: [] }
    }
    expect(await editor.theGamesDbImages(manualId, 77)).toEqual({ ok: true, data: [] })
  })
})
