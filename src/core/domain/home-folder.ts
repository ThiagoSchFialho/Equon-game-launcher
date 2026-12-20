import { normalizeName } from './text'

/**
 * A folder the user made for the "Em cima" Home (D-43). A game is in one folder at most (owner
 * decision), and a folder with no game left is deleted.
 */
export interface HomeFolder {
  id: number
  name: string
}

/** The longest name, after trimming; the database checks it too (0027). */
export const HOME_FOLDER_NAME_MAX = 40

/** The name as stored, or null when it is empty or too long once trimmed. */
export function homeFolderName(name: string): string | null {
  const normalized = normalizeName(name)
  return normalized.length === 0 || normalized.length > HOME_FOLDER_NAME_MAX ? null : normalized
}
