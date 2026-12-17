import type { GameSummary } from '../../../shared/ipc/contract'
import { t } from '../strings'

/**
 * "Em cima"'s folders (D-42, owner decisions): the games of these origins are grouped in one
 * cover-shaped folder each, instead of a cover per game. Only these two for now.
 */
export const HOME_FOLDERS: readonly { origin: string; label: string }[] = [
  { origin: 'yuzu', label: t.home.folders.yuzu },
  { origin: 'ps2', label: t.home.folders.ps2 }
]

export interface HomeFolder {
  origin: string
  label: string
  /** Its games, the most recently played first. */
  games: GameSummary[]
}

/** One item of a Home shelf: a game, or a folder (D-42). */
export type ShelfEntry =
  | {
      kind: 'game'
      game: GameSummary
      /** The origin of the open folder it shows in; null for a game of its own. */
      folder: string | null
    }
  | { kind: 'folder'; folder: HomeFolder; open: boolean }

/** A shelf with no folders: "Embaixo", and "Em cima" before D-42. */
export const shelfGames = (games: readonly GameSummary[]): ShelfEntry[] =>
  games.map((game) => ({ kind: 'game', game, folder: null }))

export interface TopShelf {
  entries: ShelfEntry[]
  /** The shelf's own items before the limit: games of their own and folders, one each. */
  items: number
  /** The first item the limit (D-31) left out, where "Mostrar todos" takes the focus; or null. */
  firstLeftOut: ShelfEntry | null
}

/**
 * The "Em cima" shelf (D-42): the games of their own, and one folder per grouped origin with any
 * game, in the place of its most recently played game (owner decision), so playing a Switch game
 * brings its folder to the front. An open folder's games follow it. The limit (D-31) counts each
 * folder as one item, like a game; the games inside a folder do not count (owner decision).
 *
 * `games` are the Home's games, the most recently played first (homeGames).
 */
export function topShelf(
  games: readonly GameSummary[],
  limit: number | null,
  openFolder: string | null
): TopShelf {
  const folders = new Map<string, HomeFolder>()
  for (const { origin, label } of HOME_FOLDERS) {
    const inside = games.filter((game) => game.origin === origin)
    if (inside.length > 0) folders.set(origin, { origin, label, games: inside })
  }
  const items: ShelfEntry[] = []
  for (const game of games) {
    const folder = folders.get(game.origin)
    if (!folder) items.push({ kind: 'game', game, folder: null })
    // In the place of its first game, the most recently played.
    else if (folder.games[0] === game) {
      items.push({ kind: 'folder', folder, open: folder.origin === openFolder })
    }
  }
  const kept = limit === null ? items : items.slice(0, limit)
  const entries = kept.flatMap((item): ShelfEntry[] =>
    item.kind === 'folder' && item.open
      ? [
          item,
          ...item.folder.games.map((inside): ShelfEntry => ({
            kind: 'game',
            game: inside,
            folder: item.folder.origin
          }))
        ]
      : [item]
  )
  return {
    entries,
    items: items.length,
    firstLeftOut: limit === null ? null : (items[limit] ?? null)
  }
}
