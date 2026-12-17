import { describe, expect, it } from 'vitest'
import { topShelf, type ShelfEntry } from '../../src/renderer/src/data/home-folders'
import type { GameSummary } from '../../src/shared/ipc/contract'
import { summary } from './fake-api'

const game = (id: number, title: string, origin: string): GameSummary =>
  summary(id, title, { origin })
/** The entries as text: a game by title (inside a folder: "> title"), a folder by its label. */
const names = (entries: ShelfEntry[]): string[] =>
  entries.map((entry) =>
    entry.kind === 'game'
      ? `${entry.folder ? '> ' : ''}${entry.game.title}`
      : `[${entry.folder.label}${entry.open ? ' aberta' : ''}]`
  )

// The Home's order: the most recently played first.
const games = [
  game(10, 'A', 'steam'),
  game(9, 'Switch 1', 'yuzu'),
  game(8, 'B', 'manual'),
  game(7, 'PS2 1', 'ps2'),
  game(6, 'Switch 2', 'yuzu'),
  game(5, 'C', 'steam'),
  game(4, 'PS2 2', 'ps2')
]

describe('"Em cima" folders (D-42)', () => {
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
    expect(names(topShelf(games, null, 'yuzu').entries)).toEqual([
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
    expect(names(topShelf(games, 2, 'yuzu').entries)).toEqual([
      'A',
      '[Nintendo Switch aberta]',
      '> Switch 1',
      '> Switch 2'
    ])
    // With no limit, nothing is left out.
    expect(topShelf(games, null, null).firstLeftOut).toBeNull()
  })

  it('has no folder for an origin without games, and leaves other origins alone', () => {
    const shelf = topShelf([game(3, 'N64', 'nintendo-64'), game(2, 'D', 'steam')], null, 'yuzu')
    expect(names(shelf.entries)).toEqual(['N64', 'D'])
  })
})
