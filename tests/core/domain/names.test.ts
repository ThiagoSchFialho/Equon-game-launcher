import { describe, expect, it } from 'vitest'
import {
  HOME_FOLDER_NAME_MAX,
  homeFolderName,
  normalizeGenreName,
  originKeyFromName,
  toUtcIso
} from '../../../src/core/domain'
import { HOME_FOLDER_NAME_MAX as CONTRACT_HOME_FOLDER_NAME_MAX } from '../../../src/shared/ipc/contract'

describe('normalizeGenreName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeGenreName('  Massively   Multiplayer ')).toBe('Massively Multiplayer')
  })
})

describe('originKeyFromName', () => {
  it.each([
    ['Nintendo 64', 'nintendo-64'],
    ['  PlayStation   3 ', 'playstation-3'],
    ['Pokémon Mini', 'pokemon-mini'],
    ['Game Boy / Color', 'game-boy-color']
  ])('%s → %s', (name, key) => {
    expect(originKeyFromName(name)).toBe(key)
  })

  it('returns null when nothing usable remains', () => {
    expect(originKeyFromName('  ***  ')).toBeNull()
    expect(originKeyFromName('')).toBeNull()
  })
})

describe('toUtcIso', () => {
  it('formats UTC with second precision', () => {
    expect(toUtcIso(new Date(Date.UTC(2026, 10, 1, 12, 34, 56, 789)))).toBe('2026-11-01T12:34:56Z')
  })
})

describe('homeFolderName (D-43)', () => {
  it('trims and collapses whitespace, refusing an empty name and one too long', () => {
    expect(homeFolderName('  Jogos   de  luta ')).toBe('Jogos de luta')
    expect(homeFolderName('   ')).toBeNull()
    expect(homeFolderName('x'.repeat(HOME_FOLDER_NAME_MAX))).toHaveLength(HOME_FOLDER_NAME_MAX)
    expect(homeFolderName('x'.repeat(HOME_FOLDER_NAME_MAX + 1))).toBeNull()
  })

  it('has the same limit as the keyboard and the IPC schema', () => {
    expect(HOME_FOLDER_NAME_MAX).toBe(CONTRACT_HOME_FOLDER_NAME_MAX)
  })
})
