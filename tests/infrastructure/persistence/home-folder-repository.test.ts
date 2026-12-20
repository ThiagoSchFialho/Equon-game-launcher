import { beforeEach, describe, expect, it } from 'vitest'
import {
  DuplicateNameError,
  InvalidNameError,
  NotFoundError,
  type HomeFolderRepository
} from '../../../src/core/application'
import {
  createHomeFolderRepository,
  migrate,
  migrations,
  openDatabase,
  type SqliteDatabase
} from '../../../src/infrastructure/persistence'
import { count, createTestDb, insertGame } from '../../helpers/db'

let db: SqliteDatabase
let folders: HomeFolderRepository

beforeEach(() => {
  db = createTestDb()
  folders = createHomeFolderRepository(db)
})

describe('HomeFolderRepository (D-43)', () => {
  it('creates a folder with the game in it, the name trimmed', () => {
    const game = insertGame(db)
    const folder = folders.create('  Jogos   de luta ', game)
    expect(folder).toEqual({ id: expect.any(Number), name: 'Jogos de luta' })
    expect(folders.folderOf(game)).toEqual(folder)
  })

  it('refuses an empty name, a name too long and a name taken, case ignored', () => {
    const game = insertGame(db)
    const other = insertGame(db, { title: 'Outro' })
    expect(() => folders.create('   ', game)).toThrow(InvalidNameError)
    expect(() => folders.create('x'.repeat(41), game)).toThrow(InvalidNameError)
    expect(folders.create('x'.repeat(40), game).name).toHaveLength(40)
    folders.create('Ação', other)
    expect(() => folders.create('AÇÃO', game)).toThrow(DuplicateNameError)
    // Another word, not another case of the same one.
    expect(folders.create('Acao', game).name).toBe('Acao')
  })

  it('creates nothing for a game that does not exist', () => {
    expect(() => folders.create('Luta', 999)).toThrow(NotFoundError)
    expect(count(db, 'home_folders')).toBe(0)
  })

  it('keeps a game in one folder at most: another one moves it (owner decision)', () => {
    const game = insertGame(db)
    const other = insertGame(db, { title: 'Outro' })
    const luta = folders.create('Luta', game)
    folders.moveGame(luta.id, other)
    const acao = folders.create('Ação', game)
    expect(folders.folderOf(game)).toEqual(acao)
    expect(folders.folderByGame()).toEqual(
      new Map([
        [game, acao],
        [other, luta]
      ])
    )
    folders.moveGame(luta.id, game)
    expect(folders.folderOf(game)).toEqual(luta)
    expect(count(db, 'home_folder_games')).toBe(2)
  })

  it('the database itself refuses a game in two folders', () => {
    const game = insertGame(db)
    const luta = folders.create('Luta', game)
    const other = insertGame(db, { title: 'Outro' })
    const acao = folders.create('Ação', other)
    expect(() =>
      db
        .prepare('INSERT INTO home_folder_games (game_id, folder_id) VALUES (?, ?)')
        .run(game, acao.id)
    ).toThrow(/UNIQUE|PRIMARY KEY/)
    expect(folders.folderOf(game)).toEqual(luta)
  })

  it('moving a game to the folder it is in changes nothing', () => {
    const game = insertGame(db)
    const folder = folders.create('Luta', game)
    folders.moveGame(folder.id, game)
    expect(folders.folderOf(game)).toEqual(folder)
    expect(count(db, 'home_folders')).toBe(1)
  })

  it('does not move to a folder or a game that does not exist', () => {
    const game = insertGame(db)
    const folder = folders.create('Luta', game)
    expect(() => folders.moveGame(999, game)).toThrow(NotFoundError)
    expect(() => folders.moveGame(folder.id, 999)).toThrow(NotFoundError)
    expect(folders.folderOf(game)).toEqual(folder)
  })

  it('deletes a folder when its last game leaves, and only then', () => {
    const game = insertGame(db)
    const other = insertGame(db, { title: 'Outro' })
    const folder = folders.create('Luta', game)
    folders.moveGame(folder.id, other)
    folders.removeGame(game)
    expect(count(db, 'home_folders')).toBe(1)
    folders.removeGame(other)
    expect(count(db, 'home_folders')).toBe(0)
    expect(folders.folderByGame().size).toBe(0)
  })

  it('deletes the folder a game moved out of when it was its last game', () => {
    const game = insertGame(db)
    const other = insertGame(db, { title: 'Outro' })
    const luta = folders.create('Luta', game)
    const acao = folders.create('Ação', other)
    folders.moveGame(acao.id, game)
    expect(db.prepare('SELECT id FROM home_folders').all()).toEqual([{ id: acao.id }])
    // Into a new folder too.
    folders.create('Corrida', other)
    expect(folders.folderOf(game)).toEqual(acao)
    folders.create('Esportes', game)
    expect(db.prepare('SELECT name FROM home_folders ORDER BY name').all()).toEqual([
      { name: 'Corrida' },
      { name: 'Esportes' }
    ])
    expect(luta.id).not.toBe(acao.id)
  })

  it('removing a game in no folder changes nothing', () => {
    const game = insertGame(db)
    const other = insertGame(db, { title: 'Outro' })
    const folder = folders.create('Luta', game)
    folders.removeGame(other)
    expect(folders.folderOf(game)).toEqual(folder)
  })

  it('a game removed from Equon leaves its folder, deleting it when it was alone there', () => {
    const game = insertGame(db)
    const other = insertGame(db, { title: 'Outro' })
    const third = insertGame(db, { title: 'Terceiro' })
    const alone = folders.create('Só ele', game)
    const shared = folders.create('Os dois', other)
    folders.moveGame(shared.id, third)
    db.prepare('DELETE FROM games WHERE id = ?').run(game)
    db.prepare('DELETE FROM games WHERE id = ?').run(other)
    expect(db.prepare('SELECT id FROM home_folders').all()).toEqual([{ id: shared.id }])
    expect(folders.folderOf(third)).toEqual(shared)
    expect(alone.id).not.toBe(shared.id)
  })

  it('never reuses the id of a deleted folder', () => {
    const game = insertGame(db)
    const first = folders.create('Luta', game)
    folders.removeGame(game)
    expect(folders.create('Corrida', game).id).toBeGreaterThan(first.id)
  })
})

describe('migration 0027 (D-43)', () => {
  const before = (): SqliteDatabase => {
    const old = openDatabase(':memory:')
    migrate(old, migrations.slice(0, 26))
    return old
  }
  const add = (target: SqliteDatabase, title: string, origin: string): number =>
    insertGame(target, { title, origin })

  it('turns the Switch and PS2 folders into folders of their own, with every game of them', () => {
    const old = before()
    const zelda = add(old, 'Zelda', 'yuzu')
    const mario = add(old, 'Mario', 'yuzu')
    const gow = add(old, 'God of War', 'ps2')
    insertGame(old, { title: 'Portal', origin: 'steam', steamId: 400 })
    add(old, 'Celeste', 'manual')
    // Hidden or not installed: the D-42 folder held every game of its origin.
    old.prepare('UPDATE games SET hidden = 1, installed = 0 WHERE id = ?').run(mario)
    migrate(old, migrations)
    const repo = createHomeFolderRepository(old)
    const byGame = repo.folderByGame()
    expect([...byGame.keys()].sort()).toEqual([zelda, mario, gow].sort())
    expect(byGame.get(zelda)?.name).toBe('Nintendo Switch')
    expect(byGame.get(mario)?.name).toBe('Nintendo Switch')
    expect(byGame.get(gow)?.name).toBe('PlayStation 2')
  })

  it('makes no folder for an origin with no game', () => {
    const old = before()
    add(old, 'God of War', 'ps2')
    migrate(old, migrations)
    expect(old.prepare('SELECT name FROM home_folders').all()).toEqual([{ name: 'PlayStation 2' }])
  })

  it('a game of those origins added later goes in no folder', () => {
    const old = before()
    add(old, 'Zelda', 'yuzu')
    migrate(old, migrations)
    const later = add(old, 'Metroid', 'yuzu')
    expect(createHomeFolderRepository(old).folderOf(later)).toBeNull()
  })
})
