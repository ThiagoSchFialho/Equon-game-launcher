import {
  DuplicateNameError,
  InvalidNameError,
  NotFoundError,
  type HomeFolderRepository
} from '../../../core/application'
import { homeFolderName, type HomeFolder } from '../../../core/domain'
import type { SqliteDatabase } from '../database'

interface FolderRow {
  id: number
  name: string
}

interface MemberRow extends FolderRow {
  game_id: number
}

const toFolder = (row: FolderRow): HomeFolder => ({ id: row.id, name: row.name })

/** Names compare with case ignored, accented letters included ("AÇÃO" is "ação"). */
const nameKey = (name: string): string => name.toLocaleLowerCase('pt-BR')

/** The user's Home folders (D-43, DATA_BASE_CONTEXT.md §3.14 and §3.15). */
export function createHomeFolderRepository(db: SqliteDatabase): HomeFolderRepository {
  const selectMembers = db.prepare<[], MemberRow>(
    `SELECT m.game_id, f.id, f.name
     FROM home_folder_games m JOIN home_folders f ON f.id = m.folder_id`
  )
  const selectOf = db.prepare<[number], FolderRow>(
    `SELECT f.id, f.name
     FROM home_folder_games m JOIN home_folders f ON f.id = m.folder_id
     WHERE m.game_id = ?`
  )
  const selectAll = db.prepare<[], FolderRow>('SELECT id, name FROM home_folders')
  const folderExists = db.prepare<[number], { id: number }>(
    'SELECT id FROM home_folders WHERE id = ?'
  )
  const gameExists = db.prepare<[number], { id: number }>('SELECT id FROM games WHERE id = ?')
  const insertFolder = db.prepare<[string], FolderRow>(
    'INSERT INTO home_folders (name) VALUES (?) RETURNING id, name'
  )
  // A game in another folder moves; the triggers of 0027 delete the folder it left when it was
  // its last game.
  const putGame = db.prepare<[number, number]>(
    `INSERT INTO home_folder_games (game_id, folder_id) VALUES (?, ?)
     ON CONFLICT (game_id) DO UPDATE SET folder_id = excluded.folder_id
     WHERE folder_id <> excluded.folder_id`
  )
  const deleteGame = db.prepare<[number]>('DELETE FROM home_folder_games WHERE game_id = ?')

  const requireGame = (gameId: number): void => {
    if (!gameExists.get(gameId)) throw new NotFoundError('Game', gameId)
  }

  return {
    folderByGame: () =>
      new Map(selectMembers.all().map((row) => [row.game_id, toFolder(row)] as const)),

    folderOf: (gameId) => {
      const row = selectOf.get(gameId)
      return row ? toFolder(row) : null
    },

    create: (name, gameId) =>
      db.transaction(() => {
        const normalized = homeFolderName(name)
        if (normalized === null) throw new InvalidNameError(name)
        const key = nameKey(normalized)
        if (selectAll.all().some((folder) => nameKey(folder.name) === key)) {
          throw new DuplicateNameError(normalized)
        }
        requireGame(gameId)
        const folder = toFolder(insertFolder.get(normalized) as FolderRow)
        putGame.run(gameId, folder.id)
        return folder
      })(),

    moveGame: (folderId, gameId) =>
      db.transaction(() => {
        if (!folderExists.get(folderId)) throw new NotFoundError('Home folder', folderId)
        requireGame(gameId)
        putGame.run(gameId, folderId)
      })(),

    removeGame: (gameId) => {
      deleteGame.run(gameId)
    }
  }
}
