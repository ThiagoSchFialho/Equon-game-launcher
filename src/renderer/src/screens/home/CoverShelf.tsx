import { useId } from 'react'
import type { GameSummary } from '../../../../shared/ipc/contract'
import { Artwork } from '../../components/Artwork'
import { GameCard } from '../../components/GameCard'
import { useFocusable } from '../../focus/focus-context'
import {
  coverWidthRem,
  homeCoverStyle,
  shelfSmallScale,
  shownCovers,
  useHomeCovers
} from '../../data/home-covers'
import type { HomeFolder, ShelfEntry } from '../../data/home-folders'
import { t } from '../../strings'
import {
  homeCardId,
  homeFolderId,
  shelfEntries,
  useCoverFocus,
  type TrailingKind
} from './useCoverFocus'
import './CoverShelf.css'

/** A folder's mosaic shows the covers of its most recently played games (owner decision, D-42). */
const MOSAIC_CELLS = 4

/*
 * A folder's tab (owner request, after an image of theirs): a round top left corner, a flat top,
 * then an S down to the body's top, round at both ends. The view box has the tab's proportions
 * (CoverShelf.css, .home-shelf__folder-tab), so the curves keep their shape. The edge leaves the
 * bottom open: the body's border runs there.
 */
const TAB_VIEW_BOX = '0 0 370 70'
const TAB_EDGE = 'M0 70 V22 A22 22 0 0 1 22 0 H280 C315 0 325 70 370 70'
const TAB_FILL = `${TAB_EDGE} Z`

/**
 * "Capas da home" › Embaixo and Em cima (D-27): a shelf close to the footer, or mirrored close
 * to the top bar, after the PS5 home (owner decisions); described here for "Embaixo". The
 * focused square cover is the large one and stays where the first cover is; the others are smaller by the name's height plus 10px, level with its bottom, and the name sits
 * next to it, above them. Each cover is placed and sized with a transform from its distance to
 * the focus, so changing the focus only animates transforms (CoverShelf.css).
 */
export function CoverShelf({
  side,
  entries,
  onOpen,
  opensToPlay,
  onMenu,
  backdropTarget,
  below,
  onCardDown,
  onFolder,
  leading,
  trailing
}: {
  /** "Embaixo" by the footer, or "Em cima" by the top bar: the same shelf, mirrored. */
  side: 'top' | 'bottom'
  /** Games, and on "Em cima" folders and an open folder's games (D-42; data/home-folders.ts). */
  entries: ShelfEntry[]
  /** A on a cover: its page, or the game itself with "Ignorar tela do jogo na home" (D-28). */
  onOpen: (game: GameSummary) => void
  /** A plays the Play sound instead of the confirm one. */
  opensToPlay: boolean
  onMenu: (game: GameSummary) => void
  /** Where the background art goes: the whole Home screen, not just this shelf. */
  backdropTarget: HTMLElement | null
  /**
   * Drawn inside the shelf, after the covers ("Em cima"'s panel, D-29): the focused game, hidden
   * while the name fades, and the focus id of its cover, to come back to.
   */
  below?: (shelf: {
    game: GameSummary | undefined
    hidden: boolean
    cardId: string | null
    /** The leading shortcut is the focused item (D-32), not a game. */
    leadingFocused: boolean
  }) => React.ReactNode
  /** Down on the focused cover; true when it used the direction ("Em cima": always). */
  onCardDown?: (game: GameSummary) => boolean
  /** A on a folder (D-42): it opens, or closes when open. */
  onFolder?: (folder: HomeFolder) => void
  /**
   * A shortcut drawn as a cover before the first game ("Em cima"'s Configurações, D-32). It sits
   * at index -1: the focus still starts on the first game.
   */
  /**
   * A shortcut drawn like `leading`, after the last game ("Em cima"'s "Mostrar todos os jogos").
   */
  trailing?: {
    id: string
    /** "Mostrar todos" or "Mostrar menos": to the focus, two items (useCoverFocus). */
    kind: TrailingKind
    label: string
    icon: string
    /** The Home background while it is focused. */
    art?: string
    onConfirm: () => void
  }
  leading?: {
    id: string
    label: string
    icon: string
    /** The Home background while it is focused (D-32). */
    art?: string
    onConfirm: () => void
    /** Down on it; true when it used the direction (D-33: into the quick settings). */
    onDown?: () => boolean
  }
}): React.JSX.Element {
  const covers = shownCovers(useHomeCovers().settings)
  const focus = useCoverFocus(
    shelfEntries(entries),
    backdropTarget,
    leading?.art ?? null,
    trailing?.kind ?? null,
    trailing?.art ?? null
  )
  const focusedEntry = entries[focus.infoIndex]
  const focusedGame = focusedEntry?.kind === 'game' ? focusedEntry.game : undefined
  const focusedFolder = focusedEntry?.kind === 'folder' ? focusedEntry.folder : undefined
  const end = entries.length
  // The open folder's games, one after the other: the line over them spans these (D-42).
  const inFolder = entries.flatMap((entry, i) =>
    entry.kind === 'game' && entry.folder !== null ? [{ i, folder: entry.folder }] : []
  )
  const folderFirst = inFolder[0]
  const folderLast = inFolder.at(-1)
  return (
    <div
      className="home-shelf"
      data-side={side}
      style={
        {
          ...homeCoverStyle(covers),
          '--small-scale': shelfSmallScale(coverWidthRem(covers)),
          // The same sizes as numbers of rem, for the folder line's width (CoverShelf.css).
          '--card-width-n': coverWidthRem(covers),
          '--card-gap-n': covers.gap / 10
        } as React.CSSProperties
      }
    >
      {focus.backdrop}
      <div className="home-shelf__row">
        {leading && (
          <div
            className="home-shelf__slot"
            data-current={focus.index === -1}
            style={{ '--rel': -1 - focus.index } as React.CSSProperties}
          >
            <ShelfShortcut
              id={leading.id}
              label={leading.label}
              icon={leading.icon}
              onConfirm={leading.onConfirm}
              onFocus={() => focus.focusCard(-1)}
              onDown={leading.onDown}
            />
          </div>
        )}
        {entries.map((entry, i) => (
          <div
            key={entry.kind === 'game' ? `game:${entry.game.id}` : `folder:${entry.folder.id}`}
            className="home-shelf__slot"
            data-current={i === focus.index}
            // An open folder's games sit lower than the other covers (owner decision, D-42).
            data-in-folder={entry.kind === 'game' && entry.folder !== null}
            style={{ '--rel': i - focus.index } as React.CSSProperties}
          >
            {entry.kind === 'game' ? (
              <GameCard
                game={entry.game}
                variant="square"
                focusId={homeCardId(entry.game)}
                statusBadges={false}
                scroll="none"
                autoFocus={i === 0}
                onFocus={() => focus.focusCard(i)}
                confirmSound={opensToPlay ? 'play' : undefined}
                onConfirm={() => onOpen(entry.game)}
                onMenu={() => onMenu(entry.game)}
                onDirection={(direction) => {
                  if (direction === 'down') return onCardDown ? onCardDown(entry.game) : false
                  // An open folder keeps the focus until B (owner decision, D-42): up, and left
                  // or right past its ends, do nothing.
                  if (entry.folder === null) return false
                  if (direction === 'up') return true
                  if (direction === 'left') return i === folderFirst?.i
                  return i === folderLast?.i
                }}
              />
            ) : (
              <ShelfFolder
                folder={entry.folder}
                open={entry.open}
                autoFocus={i === 0}
                onConfirm={() => onFolder?.(entry.folder)}
                onFocus={() => focus.focusCard(i)}
                // A folder has no panel under it: down does nothing, as on a game without one.
                swallowDown={Boolean(onCardDown)}
              />
            )}
          </div>
        ))}
        {folderFirst && folderLast && (
          <div
            // A new one for another folder, so it fades in again.
            key={`folder-line:${folderFirst.folder}`}
            className="home-shelf__folder-line"
            aria-hidden="true"
            style={
              {
                '--rel-start': folderFirst.i - focus.index,
                '--rel-end': folderLast.i - focus.index,
                '--end-current': folderLast.i === focus.index ? 1 : 0
              } as React.CSSProperties
            }
          >
            <span className="home-shelf__folder-line-body" />
          </div>
        )}
        {trailing && (
          <div
            className="home-shelf__slot"
            data-current={focus.index === end}
            style={{ '--rel': end - focus.index } as React.CSSProperties}
          >
            <ShelfShortcut
              id={trailing.id}
              label={trailing.label}
              icon={trailing.icon}
              onConfirm={trailing.onConfirm}
              onFocus={() => focus.focusCard(end)}
            />
          </div>
        )}
      </div>
      {(focusedEntry ||
        (leading && focus.infoIndex === -1) ||
        (trailing && focus.infoIndex === end)) && (
        <p
          className="home-shelf__name"
          data-hidden={focus.infoHidden}
          // Under a game of an open folder, as much lower as its cover (D-42).
          data-in-folder={focusedEntry?.kind === 'game' && focusedEntry.folder !== null}
        >
          {focusedGame
            ? focusedGame.title
            : focusedFolder
              ? focusedFolder.name
              : focus.infoIndex === end
                ? trailing?.label
                : leading?.label}
        </p>
      )}
      {below?.({
        game: focusedGame,
        hidden: focus.infoHidden,
        cardId: focusedGame ? homeCardId(focusedGame) : null,
        leadingFocused: Boolean(leading) && focus.infoIndex === -1
      })}
    </div>
  )
}

/** A cover-shaped shortcut: a see-through dark square with an icon, focused like a cover. */
function ShelfShortcut({
  id,
  label,
  icon,
  onConfirm,
  onFocus,
  onDown
}: {
  id: string
  label: string
  icon: string
  onConfirm: () => void
  onFocus: () => void
  onDown?: () => boolean
}): React.JSX.Element {
  const { setElement, focused, mouse } = useFocusable<HTMLButtonElement>(id, {
    onConfirm,
    onFocus,
    onDirection: onDown ? (direction) => direction === 'down' && onDown() : undefined,
    scroll: 'none'
  })
  return (
    <button
      ref={setElement}
      className="game-card home-shelf__shortcut"
      data-focused={focused}
      aria-label={label}
      tabIndex={-1}
      {...mouse}
    >
      <img src={icon} alt="" />
    </button>
  )
}

/**
 * A folder of "Em cima" (D-42, D-43), in a cover's square: a tab on top and a body under it with a
 * 2×2 mosaic of the square covers of its most recently played games (owner decisions), the cells
 * left dark when it has fewer than four.
 */
function ShelfFolder({
  folder,
  open,
  autoFocus,
  onConfirm,
  onFocus,
  swallowDown
}: {
  folder: HomeFolder
  open: boolean
  autoFocus: boolean
  onConfirm: () => void
  onFocus: () => void
  swallowDown: boolean
}): React.JSX.Element {
  const { setElement, focused, mouse } = useFocusable<HTMLButtonElement>(homeFolderId(folder.id), {
    autoFocus,
    onConfirm,
    onFocus,
    onDirection: swallowDown ? (direction) => direction === 'down' : undefined,
    scroll: 'none'
  })
  const shown = folder.games.slice(0, MOSAIC_CELLS)
  // One gradient per folder, with an id an SVG url() takes as it is.
  const tabGradient = `home-folder-tab-${useId().replace(/[^\w-]/g, '')}`
  return (
    <button
      ref={setElement}
      className="game-card home-shelf__folder"
      data-focused={focused}
      data-open={open}
      aria-label={folder.name}
      aria-description={t.home.folderGames(folder.games.length)}
      aria-expanded={open}
      tabIndex={-1}
      {...mouse}
    >
      <svg
        className="home-shelf__folder-tab"
        viewBox={TAB_VIEW_BOX}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={tabGradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="home-shelf__folder-tab-top" />
            <stop offset="1" className="home-shelf__folder-tab-bottom" />
          </linearGradient>
        </defs>
        <path d={TAB_FILL} fill={`url(#${tabGradient})`} />
        <path d={TAB_EDGE} className="home-shelf__folder-tab-edge" />
      </svg>
      <span className="home-shelf__folder-body">
        <span className="home-shelf__folder-mosaic">
          {Array.from({ length: MOSAIC_CELLS }, (_, i) => {
            const game = shown[i]
            return game ? (
              <Artwork
                key={game.id}
                gameId={game.id}
                kind="cover_square"
                available={game.artwork}
                version={game.artworkVersion}
                title={game.title}
                className="home-shelf__folder-cell"
              />
            ) : (
              <span key={`empty:${i}`} className="home-shelf__folder-cell" />
            )
          })}
        </span>
      </span>
    </button>
  )
}
