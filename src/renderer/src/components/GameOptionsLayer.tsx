import { useState } from 'react'
import type { GameSummary } from '../../../shared/ipc/contract'
import { useNavigation } from '../app/navigation'
import { useGames } from '../data/games'
import { useRunning } from '../data/running'
import { t } from '../strings'
import { FolderOptionsMenu, type FolderChange } from './GameFolders'
import { OptionsMenu, type OptionsMenuProps } from './OptionsMenu'
import { RemoveGameDialog } from './RemoveGameDialog'

/**
 * Options menu for a game card (Home, Library): zerado/oculto and edit for every game (a Steam
 * game edits only its details); remove, with a confirmation (a Steam game may become an exception,
 * D-26); uninstall for installed Steam games, where Steam asks for the confirmation. The user's
 * Home folders (D-43) only when the Home asks for them: the Library's menu has none (owner
 * decision, 2026-12-20).
 */
export function GameOptionsLayer({
  game,
  onClose,
  onFoldersChanged
}: {
  game: GameSummary
  onClose: () => void
  /**
   * Only from a Home cover: "Adicionar à pasta" and "Remover da pasta" (D-43). Called once the
   * game went into a folder, moved or left one; the list is already reloading.
   */
  onFoldersChanged?: (change: FolderChange) => void
}): React.JSX.Element {
  const navigation = useNavigation()
  const { reload, refresh } = useGames()
  const running = useRunning().ids.includes(game.id)
  const [confirming, setConfirming] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const steam = game.origin === 'steam'
  const uninstall = (): void => {
    void window.equon.games.uninstallSteam(game.id).then(
      (result) => {
        if (result.ok) onClose()
        else setMessage(t.game.steamOpenFailed)
      },
      () => setMessage(t.game.steamOpenFailed)
    )
  }

  if (confirming) {
    return (
      <RemoveGameDialog
        game={game}
        onCancel={() => setConfirming(false)}
        onRemoved={() => {
          reload()
          onClose()
        }}
        onFailed={() => {
          setMessage(t.remove.failed)
          setConfirming(false)
        }}
      />
    )
  }
  const menu: OptionsMenuProps = {
    title: game.title,
    beated: game.beated,
    hidden: game.hidden,
    onFlags: (flags) => {
      // The list reloads either way; a failure leaves the flag as it was.
      void window.equon.games.setFlags(game.id, flags).finally(() => {
        refresh()
        onClose()
      })
    },
    onClose,
    onEdit: () => navigation.openGameForm(game.id),
    onEditArtwork: () => navigation.openGameArtwork(game.id),
    onRemove: !running ? () => setConfirming(true) : undefined,
    onUninstall: steam && game.installed === true && !running ? uninstall : undefined,
    message
  }
  if (!onFoldersChanged) return <OptionsMenu {...menu} />
  return (
    <FolderOptionsMenu
      {...menu}
      game={game}
      onFoldersChanged={(change) => {
        onFoldersChanged(change)
        refresh()
        onClose()
      }}
    />
  )
}
