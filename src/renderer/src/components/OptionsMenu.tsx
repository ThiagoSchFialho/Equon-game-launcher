import type { GameFlagsInput } from '../../../shared/ipc/contract'
import { t } from '../strings'
import { ChoiceDialog, type ChoiceItem } from './Dialog'

/** The id of "Adicionar à pasta" (D-43), to come back to it from the list of folders. */
export const ADD_TO_FOLDER = 'add-to-folder'
const REMOVE_FROM_FOLDER = 'remove-from-folder'

export interface OptionsMenuProps {
  title: string
  beated: boolean
  hidden: boolean
  /** Saves a manual flag (every origin). */
  onFlags: (flags: GameFlagsInput) => void
  onClose: () => void
  /** Opens the list of folders, with "Criar nova pasta" (D-43). */
  onAddToFolder?: () => void
  /** Only for a game in a folder (D-43). */
  onRemoveFromFolder?: () => void
  /** The item focused first: back from a folder dialog, the item that opened it. */
  initialFocus?: string
  onEdit?: () => void
  onEditArtwork?: () => void
  onRemove?: () => void
  onUninstall?: () => void
  /** Why the last action failed. */
  message?: string | null
}

/**
 * Game options dialog (mockups "menu open"). Edit and remove are offered for non-Steam games,
 * and uninstall for installed Steam games, which Steam itself carries out and confirms (D-23).
 * No "Conquistas", "Ver página do jogo" or "Fechar": B or a click outside closes it (owner
 * decision, 2026-12-20). "Adicionar à pasta" and "Remover da pasta" handle the user's Home
 * folders (D-43, GameFolders.tsx).
 */
export function OptionsMenu({
  title,
  beated,
  hidden,
  onFlags,
  onClose,
  onAddToFolder,
  onRemoveFromFolder,
  initialFocus,
  onEdit,
  onEditArtwork,
  onRemove,
  onUninstall,
  message
}: OptionsMenuProps): React.JSX.Element {
  const items: ChoiceItem[] = [
    {
      id: 'beaten',
      label: beated ? t.menu.unmarkBeaten : t.menu.markBeaten,
      onConfirm: () => onFlags({ beated: !beated })
    },
    {
      id: 'hide',
      label: hidden ? t.menu.unhide : t.menu.hide,
      onConfirm: () => onFlags({ hidden: !hidden })
    },
    ...(onAddToFolder
      ? [{ id: ADD_TO_FOLDER, label: t.menu.addToFolder, onConfirm: onAddToFolder }]
      : []),
    ...(onRemoveFromFolder
      ? [{ id: REMOVE_FROM_FOLDER, label: t.menu.removeFromFolder, onConfirm: onRemoveFromFolder }]
      : []),
    ...(onEdit ? [{ id: 'edit', label: t.menu.edit, onConfirm: onEdit }] : []),
    ...(onEditArtwork
      ? [{ id: 'edit-artwork', label: t.menu.editArtwork, onConfirm: onEditArtwork }]
      : []),
    ...(onRemove
      ? [
          {
            id: 'remove',
            label: t.menu.remove,
            onConfirm: onRemove,
            tone: 'danger' as const,
            separated: true
          }
        ]
      : []),
    ...(onUninstall
      ? [
          {
            id: 'uninstall',
            label: t.menu.uninstall,
            onConfirm: onUninstall,
            tone: 'danger' as const,
            separated: true
          }
        ]
      : [])
  ]
  return (
    <ChoiceDialog
      id="options"
      title={title}
      items={items}
      onClose={onClose}
      initialFocus={initialFocus}
      footer={
        message ? (
          <p className="dialog__message" role="alert">
            {message}
          </p>
        ) : undefined
      }
    />
  )
}
