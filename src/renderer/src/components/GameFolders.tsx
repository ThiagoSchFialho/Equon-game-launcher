import { useState } from 'react'
import { HOME_FOLDER_NAME_MAX, type GameSummary, type Result } from '../../../shared/ipc/contract'
import { useGames } from '../data/games'
import { allHomeFolders } from '../data/home-folders'
import { t } from '../strings'
import { ChoiceDialog, type ChoiceItem } from './Dialog'
import { OnScreenKeyboard } from './OnScreenKeyboard'
import { ADD_TO_FOLDER, OptionsMenu, type OptionsMenuProps } from './OptionsMenu'

/** A game that went into a folder, moved or left one, for the Home to follow it. */
export interface FolderChange {
  gameId: number
  /** The folder it was in, or null. */
  from: number | null
  /** The folder it is in now, or null. */
  to: number | null
}

type Step = 'menu' | 'add' | 'name'

/** A name the user can fix is explained; anything else is a plain failure. */
const folderError = (code: string): string => t.homeFolders.errors[code] ?? t.homeFolders.failed

/**
 * A game's options menu with "Adicionar à pasta" and "Remover da pasta" (D-43, owner decisions,
 * 2026-12-20), only on the Home's covers. Adding opens a list in place of the menu: "Criar nova
 * pasta" (the on-screen keyboard; the game goes into the new folder) and the other folders,
 * alphabetically. A game is in one folder at most, so choosing another moves it. "Remover da
 * pasta" takes it out at once. B goes back to the menu, on "Adicionar à pasta". Mount it only
 * while the menu shows: going back to the menu starts it anew.
 */
export function FolderOptionsMenu({
  game,
  onFoldersChanged,
  message,
  ...menu
}: Omit<OptionsMenuProps, 'onAddToFolder' | 'onRemoveFromFolder' | 'initialFocus'> & {
  game: Pick<GameSummary, 'id' | 'folder'>
  /** The game went into a folder, moved or left one: reload what shows it and close the menu. */
  onFoldersChanged: (change: FolderChange) => void
}): React.JSX.Element {
  const { games } = useGames()
  const [step, setStep] = useState<Step>('menu')
  const [backTo, setBackTo] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const from = game.folder?.id ?? null

  /** Runs a change; on success the screen reloads and closes the menu. */
  const run = (
    action: Promise<Result<{ id: number } | null>>,
    to: (data: { id: number } | null) => number | null,
    failed: (message: string) => void
  ): void => {
    void action.then(
      (result) => {
        if (result.ok) onFoldersChanged({ gameId: game.id, from, to: to(result.data) })
        else failed(folderError(result.error.code))
      },
      () => failed(t.homeFolders.failed)
    )
  }

  if (step === 'name') {
    return (
      <OnScreenKeyboard
        title={t.homeFolders.newName}
        initialValue=""
        maxLength={HOME_FOLDER_NAME_MAX}
        onCancel={() => setStep('add')}
        onDone={(name) => {
          // Back to the list at once: a name taken shows there, and success closes it all.
          setStep('add')
          run(
            window.equon.homeFolders.create(name, game.id),
            (folder) => folder?.id ?? null,
            setError
          )
        }}
      />
    )
  }

  if (step === 'add') {
    const others = (games.status === 'ready' ? allHomeFolders(games.data) : []).filter(
      (folder) => folder.id !== from
    )
    const items: ChoiceItem[] = [
      {
        id: 'create',
        label: t.homeFolders.create,
        onConfirm: () => {
          setError(null)
          setStep('name')
        }
      },
      ...others.map((folder, i) => ({
        id: `folder:${folder.id}`,
        label: folder.name,
        separated: i === 0,
        onConfirm: () =>
          run(window.equon.homeFolders.moveGame(folder.id, game.id), () => folder.id, setError)
      }))
    ]
    return (
      <ChoiceDialog
        id="home-folder-add"
        title={t.homeFolders.addTitle}
        items={items}
        onClose={() => {
          setError(null)
          setBackTo(ADD_TO_FOLDER)
          setStep('menu')
        }}
        footer={
          error ? (
            <p className="dialog__message" role="alert">
              {error}
            </p>
          ) : undefined
        }
      />
    )
  }

  return (
    <OptionsMenu
      {...menu}
      onAddToFolder={() => {
        setRemoveError(null)
        setError(null)
        setStep('add')
      }}
      onRemoveFromFolder={
        from === null
          ? undefined
          : () => run(window.equon.homeFolders.removeGame(game.id), () => null, setRemoveError)
      }
      initialFocus={backTo}
      message={removeError ?? message}
    />
  )
}
