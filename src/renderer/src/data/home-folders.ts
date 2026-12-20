import type { GameSummary, HomeFolderInfo } from '../../../shared/ipc/contract'

/** Alphabetical, accents and case ignored as a reader would ("Ação" before "Aventura"). */
export const byFolderName = (a: HomeFolderInfo, b: HomeFolderInfo): number =>
  a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }) || a.id - b.id

/**
 * Every folder the user made (D-43), alphabetically: a folder exists only while it has a game,
 * so the library's games name them all, hidden and uninstalled ones included.
 */
export function allHomeFolders(games: readonly GameSummary[]): HomeFolderInfo[] {
  const folders = new Map<number, HomeFolderInfo>()
  for (const { folder } of games) if (folder) folders.set(folder.id, folder)
  return [...folders.values()].sort(byFolderName)
}

/** A folder on the "Em cima" shelf, with the games the Home shows. */
export interface HomeFolder {
  id: number
  name: string
  /** Its games on the Home, the most recently played first. */
  games: GameSummary[]
}

/** One item of a Home shelf: a game, or a folder (D-42, D-43). */
export type ShelfEntry =
  | {
      kind: 'game'
      game: GameSummary
      /** The id of the open folder it shows in; null for a game of its own. */
      folder: number | null
    }
  | { kind: 'folder'; folder: HomeFolder; open: boolean }

/** A shelf with no folders: "Embaixo". */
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
 * The "Em cima" shelf: the games in no folder, and each of the user's folders (D-43) with a game
 * on the Home, in the place of its most recently played game (owner decision, D-42), so playing
 * a game brings its folder to the front. A game is in one folder at most. An open folder's games
 * follow it. The limit (D-31) counts each folder as one item, like a game; the games inside a folder do
 * not count (owner decision).
 *
 * `games` are the Home's games, the most recently played first (homeGames).
 */
export function topShelf(
  games: readonly GameSummary[],
  limit: number | null,
  openFolder: number | null
): TopShelf {
  const folders = new Map<number, HomeFolder>()
  for (const game of games) {
    if (!game.folder) continue
    const { id, name } = game.folder
    const folder = folders.get(id) ?? { id, name, games: [] }
    folder.games.push(game)
    folders.set(id, folder)
  }
  const items: ShelfEntry[] = []
  for (const game of games) {
    const folder = game.folder ? folders.get(game.folder.id) : undefined
    if (!folder) items.push({ kind: 'game', game, folder: null })
    // In the place of its first game, the most recently played.
    else if (folder.games[0] === game) {
      items.push({ kind: 'folder', folder, open: folder.id === openFolder })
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
            folder: item.folder.id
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
