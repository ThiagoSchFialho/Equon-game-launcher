import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  HOME_GAMES_LIMIT,
  TOP_HOME_GAMES_LIMIT,
  type GameSummary
} from '../../../shared/ipc/contract'
import { hasSection, useNavigation } from '../app/navigation'
import { Footer, type Hint } from '../components/Footer'
import type { FolderChange } from '../components/GameFolders'
import { GameOptionsLayer } from '../components/GameOptionsLayer'
import { StateMessage } from '../components/StateMessage'
import { TopBar } from '../components/TopBar'
import { useGames } from '../data/games'
import { useHomeCovers } from '../data/home-covers'
import { shelfGames, topShelf, type HomeFolder } from '../data/home-folders'
import { useHomeLaunch } from '../data/home-launch'
import { useFocusManager, useScreenActions } from '../focus/focus-context'
import { FocusScope } from '../focus/FocusProvider'
import { homeGames } from '../../../shared/library-view'
import { t } from '../strings'
import { CenteredCovers } from './home/CenteredCovers'
import { CoverShelf } from './home/CoverShelf'
import { SPOTLIGHT_PREFIX } from './home/GameSpotlight'
import { SHOW_ALL_ID, TopHome } from './home/TopHome'
import { HOME_SCOPE, homeCardId, homeFolderId } from './home/useCoverFocus'
import { useUiSounds } from '../sound/sound-context'
import './HomeScreen.css'

const hints = (directLaunch: boolean): Hint[] => [
  { button: 'LB/RB', label: t.hints.navigate },
  { button: 'menu', label: t.hints.options },
  // A starts the game, so X opens its page (owner decision, D-28).
  ...(directLaunch ? [{ button: 'X', label: t.hints.details } satisfies Hint] : []),
  { button: 'A', label: directLaunch ? t.hints.play : t.hints.open }
]
const MENU_HINTS: Hint[] = [
  { button: 'A', label: t.hints.select },
  { button: 'B', label: t.hints.back }
]

export function HomeScreen(): React.JSX.Element {
  const navigation = useNavigation()
  const manager = useFocusManager()
  const sounds = useUiSounds()
  const { games, reload, markLaunched } = useGames()
  const [menuGame, setMenuGame] = useState<GameSummary | null>(null)
  const [homeElement, setHomeElement] = useState<HTMLDivElement | null>(null)
  // "Capas da home" › Posição (D-27): "Centro" is its own layout; "Em cima" and "Embaixo" are
  // the same shelf, mirrored, and "Em cima" adds a panel under it (D-29).
  const homeCovers = useHomeCovers()
  const covers = homeCovers.settings
  const position = covers.position
  const { directLaunch } = useHomeLaunch()
  // The game "Em cima"'s panel shows, for X while the focus is in the panel.
  const panelGame = useRef<GameSummary | null>(null)
  const setPanelGame = useCallback((game: GameSummary | null) => {
    panelGame.current = game
  }, [])
  // One launch at a time: a second A while the first is on its way does nothing.
  const launching = useRef(false)

  /**
   * A on a cover (D-28): with "Ignorar tela do jogo na home", the game starts like Jogar does
   * (launch image, session). If it cannot start, the Home screen has nowhere to say why, so the
   * game's page opens and explains it.
   */
  const open = (game: GameSummary): void => {
    if (!directLaunch) {
      navigation.openGame(game.id)
      return
    }
    if (launching.current) return
    launching.current = true
    const failed = (): void => navigation.openGame(game.id)
    void window.equon.games
      .launch(game.id)
      .then((result) => (result.ok ? markLaunched(game.id) : failed()), failed)
      .finally(() => {
        launching.current = false
      })
  }

  // "Limitar quantidade de jogos na home" (D-31): the most recently played first, so the limit
  // keeps the latest ones.
  const all = games.status === 'ready' ? homeGames(games.data) : []
  // "Em cima" limits to 8 and offers "Mostrar todos os jogos" after them (owner decisions).
  const limit = position === 'top' ? TOP_HOME_GAMES_LIMIT : HOME_GAMES_LIMIT
  const limited = covers.limited && !(position === 'top' && homeCovers.showAll)
  // "Em cima" groups games in the user's folders (D-42, D-43); the limit counts each folder as
  // one item, like a game (owner decision).
  const shelf =
    position === 'top' ? topShelf(all, limited ? limit : null, homeCovers.openFolder) : null
  // The games on screen, an open folder's included.
  const shown = shelf
    ? shelf.entries.flatMap((entry) => (entry.kind === 'game' ? [entry.game] : []))
    : limited
      ? all.slice(0, limit)
      : all
  const items = shelf ? shelf.items : all.length
  const canShowAll = position === 'top' && limited && items > limit
  // Every game showing with the limit on: "Mostrar menos" goes back to 8 (owner decisions).
  const canShowLess = position === 'top' && covers.limited && homeCovers.showAll && items > limit
  // A on "Mostrar todos os jogos": every game, the setting unchanged, and the focus on the first
  // item that was left out, a game or a folder.
  const pendingFocus = useRef<string | null>(null)
  const showAll = (): void => {
    const next = shelf?.firstLeftOut
    pendingFocus.current = !next
      ? null
      : next.kind === 'game'
        ? homeCardId(next.game)
        : homeFolderId(next.folder.id)
    homeCovers.setShowAll(true)
  }
  // A on a folder (D-42): it opens with the focus on its first game, closing any other; A on an
  // open folder closes it, the focus staying on it.
  const toggleFolder = (folder: HomeFolder): void => {
    if (homeCovers.openFolder === folder.id) {
      homeCovers.setOpenFolder(null)
      return
    }
    const first = folder.games[0]
    pendingFocus.current = first ? homeCardId(first) : null
    homeCovers.setOpenFolder(folder.id)
  }
  // "Mostrar menos": back to 8, the focus on "Mostrar todos", which takes its place.
  const showLess = (): void => {
    pendingFocus.current = SHOW_ALL_ID
    homeCovers.setShowAll(false)
  }
  // "Adicionar à pasta" or "Remover da pasta" (D-43): once the list comes back changed, the focus
  // follows the game, to its cover when it shows (on its own, or in the open folder) or else to
  // its folder. A game taken or moved out of the open folder closes it, so the focus, which stays
  // in an open folder (D-42), is not left outside one; until the list is back it waits there.
  const follow = useRef<{ gameId: number; before: GameSummary[] } | null>(null)
  const foldersChanged = (change: FolderChange): void => {
    if (games.status === 'ready') follow.current = { gameId: change.gameId, before: games.data }
    const left = change.from
    if (left !== null && left !== change.to && homeCovers.openFolder === left) {
      pendingFocus.current = homeFolderId(left)
      homeCovers.setOpenFolder(null)
    }
  }
  // Before the screen is painted: otherwise the shelf showed one frame with the focus past the
  // last game, where "Mostrar todos" was, and slid back to the 11th (owner's report).
  useLayoutEffect(() => {
    const pending = follow.current
    if (pending && games.status === 'ready' && games.data !== pending.before) {
      follow.current = null
      pendingFocus.current = null
      const entries = shelf?.entries ?? []
      const target =
        entries.find((entry) => entry.kind === 'game' && entry.game.id === pending.gameId) ??
        entries.find(
          (entry) =>
            entry.kind === 'folder' && entry.folder.games.some((game) => game.id === pending.gameId)
        )
      if (target) {
        manager.focus(
          target.kind === 'game' ? homeCardId(target.game) : homeFolderId(target.folder.id)
        )
      }
    }
    if (!pendingFocus.current) return
    manager.focus(pendingFocus.current)
    pendingFocus.current = null
  })

  useScreenActions({
    // At either end there is no handler, so LB/RB do nothing and play no sound.
    previousSection: hasSection('home', -1) ? () => navigation.stepSection(-1) : undefined,
    nextSection: hasSection('home', 1) ? () => navigation.stepSection(1) : undefined,
    // With "Ignorar tela do jogo na home", X on a cover opens the game's page (owner decision).
    secondary: directLaunch
      ? () => {
          const focused = manager.focusedId
          // On a cover, its game; in "Em cima"'s panel, the game the panel shows (owner decision).
          const game =
            shown.find((candidate) => homeCardId(candidate) === focused) ??
            (focused?.startsWith(SPOTLIGHT_PREFIX) ? panelGame.current : null)
          if (!game) return
          sounds.play('confirm')
          // Back from the game page, the Home comes back to its cover.
          manager.focus(homeCardId(game))
          navigation.openGame(game.id)
        }
      : undefined
  })

  let content: React.JSX.Element
  if (games.status === 'loading') {
    content = <StateMessage message={t.library.loading} />
  } else if (games.status === 'error') {
    content = (
      <StateMessage
        tone="error"
        message={t.library.error}
        action={{ id: 'home:retry', label: t.library.retry, onConfirm: reload }}
      />
    )
  } else if ((shelf ? shelf.entries.length : shown.length) === 0) {
    content = (
      <StateMessage
        message={t.home.empty}
        hint={t.home.emptyHint}
        action={{
          id: 'home:open-library',
          label: t.home.openLibrary,
          onConfirm: () => navigation.goToSection('library')
        }}
      />
    )
  } else {
    content =
      position === 'center' ? (
        <CenteredCovers
          games={shown}
          onOpen={open}
          opensToPlay={directLaunch}
          onMenu={setMenuGame}
          backdropTarget={homeElement}
        />
      ) : shelf ? (
        // "Em cima" adds the focused game's panel under the shelf (D-29) and folders (D-42).
        <TopHome
          entries={shelf.entries}
          onOpen={open}
          onFolder={toggleFolder}
          opensToPlay={directLaunch}
          onMenu={setMenuGame}
          backdropTarget={homeElement}
          onPanelGame={setPanelGame}
          more={
            canShowAll
              ? { expanded: false, onConfirm: showAll }
              : canShowLess
                ? { expanded: true, onConfirm: showLess }
                : undefined
          }
        />
      ) : (
        <CoverShelf
          side={position}
          entries={shelfGames(shown)}
          onOpen={open}
          opensToPlay={directLaunch}
          onMenu={setMenuGame}
          backdropTarget={homeElement}
        />
      )
  }

  return (
    <FocusScope id={HOME_SCOPE}>
      <div className="screen home" ref={setHomeElement}>
        <TopBar active="home" />
        <main className="screen__main">{content}</main>
        <Footer hints={menuGame ? MENU_HINTS : hints(directLaunch)} />
      </div>
      {menuGame && (
        <GameOptionsLayer
          game={menuGame}
          onClose={() => setMenuGame(null)}
          onFoldersChanged={foldersChanged}
        />
      )}
    </FocusScope>
  )
}
