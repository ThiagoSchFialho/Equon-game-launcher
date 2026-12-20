import { describe, expect, it } from 'vitest'
import { allHomeFolders, topShelf, type ShelfEntry } from '../../src/renderer/src/data/home-folders'
import type { GameSummary, HomeFolderInfo } from '../../src/shared/ipc/contract'
import { summary } from './fake-api'

const switchFolder: HomeFolderInfo = { id: 1, name: 'Nintendo Switch' }
const ps2Folder: HomeFolderInfo = { id: 2, name: 'PlayStation 2' }
const game = (id: number, title: string, folder: HomeFolderInfo | null = null): GameSummary =>
  summary(id, title, { folder })
/** The entries as text: a game by title (inside a folder: "> title"), a folder by its name. */
const names = (entries: ShelfEntry[]): string[] =>
  entries.map((entry) =>
    entry.kind === 'game'
      ? `${entry.folder ? '> ' : ''}${entry.game.title}`
      : `[${entry.folder.name}${entry.open ? ' aberta' : ''}]`
  )

// The Home's order: the most recently played first.
const games = [
  game(10, 'A'),
  game(9, 'Switch 1', switchFolder),
  game(8, 'B'),
  game(7, 'PS2 1', ps2Folder),
  game(6, 'Switch 2', switchFolder),
  game(5, 'C'),
  game(4, 'PS2 2', ps2Folder)
]

describe('"Em cima" folders (D-42, D-43)', () => {
  it('puts each folder in the place of its most recently played game', () => {
    expect(names(topShelf(games, null, null).entries)).toEqual([
      'A',
      '[Nintendo Switch]',
      'B',
      '[PlayStation 2]',
      'C'
    ])
  })

  it('shows an open folder’s games after it, most recent first', () => {
    expect(names(topShelf(games, null, switchFolder.id).entries)).toEqual([
      'A',
      '[Nintendo Switch aberta]',
      '> Switch 1',
      '> Switch 2',
      'B',
      '[PlayStation 2]',
      'C'
    ])
  })

  it('counts each folder as one item of the limit, its games not at all', () => {
    const shelf = topShelf(games, 3, null)
    expect(names(shelf.entries)).toEqual(['A', '[Nintendo Switch]', 'B'])
    // What "Mostrar todos" counts and where it takes the focus.
    expect(shelf.items).toBe(5)
    expect(shelf.firstLeftOut?.kind).toBe('folder')
    // An open folder shows all its games, within the same limit.
    expect(names(topShelf(games, 2, switchFolder.id).entries)).toEqual([
      'A',
      '[Nintendo Switch aberta]',
      '> Switch 1',
      '> Switch 2'
    ])
    // With no limit, nothing is left out.
    expect(topShelf(games, null, null).firstLeftOut).toBeNull()
  })

  it('groups by folder, not by origin: a game of any origin, in no folder, shows on its own', () => {
    const shelf = topShelf(
      [summary(3, 'Zelda', { origin: 'yuzu' }), summary(2, 'Portal', { origin: 'steam' })],
      null,
      switchFolder.id
    )
    expect(names(shelf.entries)).toEqual(['Zelda', 'Portal'])
  })

  it('ignores an open folder that no longer exists', () => {
    expect(names(topShelf(games, null, 99).entries)).toEqual([
      'A',
      '[Nintendo Switch]',
      'B',
      '[PlayStation 2]',
      'C'
    ])
  })
})

describe('allHomeFolders (D-43)', () => {
  it('names every folder once, alphabetically, from every game of the library', () => {
    const acao: HomeFolderInfo = { id: 5, name: 'Ação' }
    const zebra: HomeFolderInfo = { id: 6, name: 'zebra' }
    const hidden = summary(1, 'Oculto', { hidden: true, installed: false, folder: zebra })
    expect(allHomeFolders([...games, hidden, game(11, 'D', acao)])).toEqual([
      acao,
      switchFolder,
      ps2Folder,
      zebra
    ])
  })
})
