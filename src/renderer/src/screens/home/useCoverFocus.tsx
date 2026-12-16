import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { GameSummary } from '../../../../shared/ipc/contract'
import { HomeArtBackdrop } from '../../components/HomeArtBackdrop'
import { homeArtUrl, shownHomeArt, useHomeArt } from '../../data/home-art'
import { useHomeCovers } from '../../data/home-covers'
import { HOME_FOLDERS, type HomeFolder, type ShelfEntry } from '../../data/home-folders'
import { useFocusManager } from '../../focus/focus-context'
import { prefersReducedMotion } from '../../focus/focus-manager'

export const HOME_SCOPE = 'screen:home'

/**
 * The focus id of a Home cover, in every layout. Its own: the Library's square cards are
 * `game-card:square:<id>`, and the same id on both screens kept a Home focus in the Library.
 */
export const homeCardId = (game: GameSummary): string => `home-card:${game.id}`
/** The focus id of an "Em cima" folder (D-42). */
export const homeFolderId = (origin: string): string => `home-folder:${origin}`

/**
 * An item of a Home row as the focus sees it: a key that stays with it when the row changes
 * (a game's id; a negative number for anything else), its focus id and its background art.
 */
export interface CoverEntry {
  key: number
  focusId: string
  art: string | null
}

export const gameEntry = (game: GameSummary): CoverEntry => ({
  key: game.id,
  focusId: homeCardId(game),
  art: homeArtUrl(game)
})

/** A folder's key: below the other negative keys (-1 to -4), one per folder. */
const folderKey = (folder: HomeFolder): number =>
  -10 - HOME_FOLDERS.findIndex((known) => known.origin === folder.origin)

/** The entries of a shelf; a folder shows the art of its most recently played game. */
export const shelfEntries = (entries: readonly ShelfEntry[]): CoverEntry[] =>
  entries.map((entry) =>
    entry.kind === 'game'
      ? gameEntry(entry.game)
      : {
          key: folderKey(entry.folder),
          focusId: homeFolderId(entry.folder.origin),
          art: entry.folder.games[0] ? homeArtUrl(entry.folder.games[0]) : null
        }
  )
/** Each half of the name's fade: half of --motion-focus (CenteredCovers.css, CoverShelf.css). */
const INFO_FADE_MS = 70
/**
 * The background art (D-25) changes once the focus stops: a held direction would otherwise
 * swap a large blurred image every 110 ms.
 */
const ART_SETTLE_MS = 150
/** The art layer of the item at index -1; game ids are always positive. */
const LEADING_ART = -1
/**
 * The item after the last game (`entries.length`), which has no art: "Mostrar todos os jogos"
 * (TRAILING_MORE) or "Mostrar menos" (TRAILING_LESS), two items as far as the focus goes.
 */
const TRAILING_MORE = -2
const TRAILING_LESS = -3
export type TrailingKind = 'more' | 'less'
const trailingKey = (kind: TrailingKind): number =>
  kind === 'more' ? TRAILING_MORE : TRAILING_LESS
/** The art layer of the item after the last game: one image for both, so no fade between them. */
const TRAILING_ART = -4

/** An item of the row by its key (LEADING_ART for index -1), and where it was then. */
interface Item {
  key: number
  at: number
}

export interface CoverFocus {
  /** The focused card: the layout moves to it at once. */
  index: number
  /** The card the name block shows, which follows `index` once the name has faded out. */
  infoIndex: number
  infoHidden: boolean
  /** Call from each card's onFocus. */
  focusCard(index: number): void
  /** The background art of the focused game (D-25), portalled onto the whole Home screen. */
  backdrop: React.ReactNode
}

/**
 * What both Home layouts share (D-27, "Centro" and "Embaixo"): which card is focused, the name
 * that fades out, moves while hidden and fades in for the new card, and the background art.
 * Coming back to Home starts on the restored game (homeCardId), so the row does not travel to
 * it on screen.
 */
export function useCoverFocus(
  /** The row's items in order: games (gameEntry), and on "Em cima" folders too (D-42). */
  entries: CoverEntry[],
  backdropTarget: HTMLElement | null,
  /** The background art of the item at index -1 (D-32: the Settings shortcut), if any. */
  leadingArt: string | null = null,
  /** The item drawn after the last game, if any. */
  trailing: TrailingKind | null = null,
  /** Its background art ("Mostrar todos" and "Mostrar menos" share one), if any. */
  trailingArt: string | null = null
): CoverFocus {
  const homeArt = shownHomeArt(useHomeArt().settings, useHomeCovers().settings.position)
  const manager = useFocusManager()
  // The focused item and the one the name shows are kept as keys (LEADING_ART for index -1), not
  // positions: when a game closes it moves to the front of the Home, and the focus, which stays
  // on its card, must take the layout with it.
  const [focused, setFocused] = useState<Item>(() => {
    const restored = manager.rememberedFocus(HOME_SCOPE)
    const at = Math.max(
      entries.findIndex((entry) => entry.focusId === restored),
      0
    )
    return { key: entries[at]?.key ?? LEADING_ART, at }
  })
  const [info, setInfo] = useState<Item>(focused)
  const indexOf = (item: Item): number => {
    if (item.key === LEADING_ART) return -1
    if (item.key === TRAILING_MORE || item.key === TRAILING_LESS) {
      // While drawn, after the last game.
      if (trailing && item.key === trailingKey(trailing)) return entries.length
      // Gone, after "Mostrar todos": where it was, which is where the first game it showed now
      // is, so the shelf does not move (owner's idea). After "Mostrar menos": its place is past
      // the shorter list, so the item that follows it there, "Mostrar todos".
      if (item.at < entries.length) return item.at
      return trailing ? entries.length : entries.length - 1
    }
    const found = entries.findIndex((entry) => entry.key === item.key)
    // An item that has just left the list (a game, a closed folder's game): where it was.
    return found !== -1 ? found : Math.max(0, Math.min(item.at, entries.length - 1))
  }
  const index = indexOf(focused)
  const infoIndex = indexOf(info)
  const [infoHidden, setInfoHidden] = useState(false)
  const infoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // The background art: the items of the last two images, the newest fading in on top. Until
  // the first focus, the guessed item: a layout that mounts again (Settings answering after the
  // games, "Centro" giving way to "Em cima") keeps the same focus id, so no focus comes.
  const [artLayers, setArtLayers] = useState<number[]>([])
  const artTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (infoTimer.current) clearTimeout(infoTimer.current)
      if (artTimer.current) clearTimeout(artTimer.current)
    },
    []
  )

  // The first place is the most recent game. When another game takes it (one played outside
  // Equon, synced from Steam at startup), a focus on the first place moves to it; a focus on any
  // other card stays on its game, as for a game that just started (owner decision).
  const firstKey = entries[0]?.key
  const previousFirst = useRef(firstKey)
  useEffect(() => {
    const before = previousFirst.current
    previousFirst.current = firstKey
    const first = entries[0]
    if (before === undefined || before === firstKey || !first) return
    const was = entries.find((entry) => entry.key === before)
    if (was && manager.focusedId === was.focusId) manager.focus(first.focusId)
  }, [firstKey, entries, manager])

  const byKey = new Map(entries.map((entry) => [entry.key, entry]))
  // A layer is an item's key, LEADING_ART for the item at index -1 or TRAILING_ART for the one
  // after the last game; all resolve to a URL.
  const artUrl = (id: number): string | null | undefined => {
    if (id === LEADING_ART) return leadingArt
    if (id === TRAILING_ART) return trailingArt
    return byKey.get(id)?.art
  }
  const artIdAt = (i: number): number | undefined => {
    if (i === -1) return leadingArt ? LEADING_ART : undefined
    if (i === entries.length && trailing) return trailingArt ? TRAILING_ART : undefined
    return entries[i]?.key
  }

  const showArt = (id: number | undefined): void => {
    if (id === undefined) return
    setArtLayers((layers) => {
      if (layers.at(-1) === id) return layers
      // No fade without motion, or onto an item with no art: straight to the new one.
      if (prefersReducedMotion() || !artUrl(id)) return [id]
      return [...layers.slice(-1), id]
    })
  }

  const itemAt = (i: number): Item => ({
    key:
      i === -1
        ? LEADING_ART
        : i === entries.length && trailing
          ? trailingKey(trailing)
          : (entries[i]?.key ?? LEADING_ART),
    at: i
  })

  const focusCard = (i: number): void => {
    setFocused(itemAt(i))
    // The first focus (the screen opening or coming back) shows its art at once, without a fade.
    const opening = artIdAt(i)
    if (opening !== undefined) setArtLayers((layers) => (layers.length === 0 ? [opening] : layers))
    if (artTimer.current) clearTimeout(artTimer.current)
    artTimer.current = setTimeout(() => {
      artTimer.current = null
      showArt(artIdAt(i))
    }, ART_SETTLE_MS)
    // Already there, as when the screen opens or comes back: nothing to fade.
    if (i === infoIndex && !infoTimer.current) return
    if (infoTimer.current) clearTimeout(infoTimer.current)
    // A held direction keeps it hidden: it only shows where the focus stops.
    setInfoHidden(true)
    infoTimer.current = setTimeout(
      () => {
        infoTimer.current = null
        setInfo(itemAt(i))
        setInfoHidden(false)
      },
      prefersReducedMotion() ? 0 : INFO_FADE_MS
    )
  }

  const backdrop =
    homeArt.enabled && backdropTarget
      ? createPortal(
          <HomeArtBackdrop
            layers={(artLayers.length > 0 ? artLayers : [focused.key]).flatMap((id) => {
              const url = artUrl(id)
              return url === undefined ? [] : [{ gameId: id, url }]
            })}
            blur={homeArt.blur}
            dim={homeArt.dim}
            onSettled={() => setArtLayers((layers) => layers.slice(-1))}
          />,
          backdropTarget
        )
      : null

  return {
    index,
    infoIndex,
    infoHidden,
    focusCard,
    backdrop
  }
}
