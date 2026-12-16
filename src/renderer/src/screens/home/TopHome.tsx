import { useSyncExternalStore } from 'react'
import type { GameSummary } from '../../../../shared/ipc/contract'
import settingsBackground from '../../assets/backgrounds/settings.png'
import showAllBackground from '../../assets/backgrounds/show-all.png'
import libraryIcon from '../../assets/icons/library.svg'
import settingsIcon from '../../assets/icons/settings.svg'
import { useNavigation } from '../../app/navigation'
import type { HomeFolder, ShelfEntry } from '../../data/home-folders'
import { useFocusManager, useScreenActions } from '../../focus/focus-context'
import { t } from '../../strings'
import { CoverShelf } from './CoverShelf'
import { GameSpotlight, SPOTLIGHT_PREFIX } from './GameSpotlight'
import { QUICK_PREFIX, QuickSettings } from './QuickSettings'
import { homeCardId, homeFolderId } from './useCoverFocus'

const SHORTCUT_ID = 'home:settings'
export const SHOW_ALL_ID = 'home:show-all'
export const SHOW_LESS_ID = 'home:show-less'

/**
 * "Capas da home" › Em cima (D-27, D-29): the shelf by the top bar, with the focused game's panel
 * under it, and a shortcut to Settings before the first game (D-32). Down on the focused cover
 * enters the panel; up, or B, comes back to that cover (GameSpotlight.tsx). The Switch and PS2
 * games are in folders (D-42): A on one opens it, and the focus stays among its games until B,
 * which closes it with the focus on the folder (CoverShelf.tsx keeps it there).
 */
export function TopHome({
  entries,
  onOpen,
  onFolder,
  opensToPlay,
  onMenu,
  backdropTarget,
  onPanelGame,
  more
}: {
  /** The shelf: games, folders and the open folder's games (data/home-folders.ts, topShelf). */
  entries: ShelfEntry[]
  onOpen: (game: GameSummary) => void
  /** A on a folder: it opens, or closes when open (D-42). */
  onFolder: (folder: HomeFolder) => void
  opensToPlay: boolean
  onMenu: (game: GameSummary) => void
  backdropTarget: HTMLElement | null
  /** The game the panel shows (GameSpotlight), or null with none. */
  onPanelGame?: (game: GameSummary | null) => void
  /**
   * After the last cover, with the limit on: "Mostrar todos os jogos" while some games are left
   * out, "Mostrar menos" once they all show. One item, so the focus stays on it either way.
   */
  more?: { expanded: boolean; onConfirm: () => void }
}): React.JSX.Element {
  const navigation = useNavigation()
  const manager = useFocusManager()

  // B on one of the open folder's games (or on the folder, reached with the mouse) closes it, the
  // focus on the folder (owner decision, D-42). Anywhere else B does nothing, with no sound.
  const focusedId = useSyncExternalStore(manager.subscribe, () => manager.focusedId)
  const open = entries.find((entry) => entry.kind === 'folder' && entry.open)
  const openFolder = open?.kind === 'folder' ? open.folder : null
  const inOpenFolder =
    openFolder !== null &&
    (focusedId === homeFolderId(openFolder.origin) ||
      openFolder.games.some((game) => homeCardId(game) === focusedId))
  useScreenActions({
    back:
      inOpenFolder && openFolder
        ? () => {
            manager.focus(homeFolderId(openFolder.origin))
            onFolder(openFolder)
          }
        : undefined
  })

  // Into the panel: its first achievement, or "Ver todas" when there is none. With no panel to
  // enter, down does nothing: the focus never wanders off to another cover.
  const enterPanel = (): boolean => {
    for (const id of [`${SPOTLIGHT_PREFIX}tile:0`, `${SPOTLIGHT_PREFIX}all`]) {
      manager.focus(id)
      if (manager.focusedId === id) return true
    }
    return true
  }

  return (
    <CoverShelf
      side="top"
      entries={entries}
      onOpen={onOpen}
      onFolder={onFolder}
      opensToPlay={opensToPlay}
      onMenu={onMenu}
      backdropTarget={backdropTarget}
      onCardDown={enterPanel}
      // A shortcut to Settings before the first game (owner decision, D-32).
      leading={{
        id: SHORTCUT_ID,
        label: t.settings.title,
        icon: settingsIcon,
        // The owner's image behind the Home while the shortcut is focused (D-32).
        art: settingsBackground,
        onConfirm: () => navigation.openSettings(),
        // Into the quick settings (D-33); it always stays on the shelf otherwise.
        onDown: () => {
          manager.focus(`${QUICK_PREFIX}0`)
          return true
        }
      }}
      // After the last game, styled like the Settings shortcut (owner decision).
      trailing={
        more
          ? {
              id: more.expanded ? SHOW_LESS_ID : SHOW_ALL_ID,
              kind: more.expanded ? 'less' : 'more',
              label: more.expanded ? t.home.showLess : t.home.showAll,
              icon: libraryIcon,
              // The owner's image behind the Home while it is focused, both ways.
              art: showAllBackground,
              onConfirm: more.onConfirm
            }
          : undefined
      }
      below={({ game, hidden, cardId, leadingFocused }) =>
        leadingFocused ? (
          <QuickSettings shortcutId={SHORTCUT_ID} hidden={hidden} />
        ) : (
          <GameSpotlight
            game={game}
            hidden={hidden}
            cardId={cardId}
            onOpenAchievements={(target) => navigation.openGameAchievements(target.id)}
            onShown={onPanelGame}
          />
        )
      }
    />
  )
}
