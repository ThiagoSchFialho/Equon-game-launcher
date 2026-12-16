import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  NavigationContext,
  currentSection,
  isSectionRoute,
  settingsRoute,
  formRoute,
  gameAchievementsRoute,
  gameArtworkRoute,
  previousRoute,
  stepSection,
  type Navigation,
  type Route
} from './app/navigation'
import { DEFAULT_LIBRARY_VIEW, type LibraryView } from '../../shared/library-view'
import type { AchievementSort } from '../../shared/achievements-view'
import { SystemMenuContext, type SystemMenuState } from './app/system-menu'
import { ScreenErrorBoundary } from './components/ScreenErrorBoundary'
import { SplashScreen } from './components/SplashScreen'
import { SYSTEM_MENU_SCOPE, SystemMenu } from './components/SystemMenu'
import { AchievementSortContext, type AchievementSortState } from './data/achievements'
import { BackgroundActivityContext, useBackgroundActivityLoader } from './data/background-activity'
import { GamesContext, useGamesLoader } from './data/games'
import { DEFAULT_HOME_ART, HomeArtContext, type HomeArtState } from './data/home-art'
import { DEFAULT_HOME_COVERS, HomeCoversContext, type HomeCoversState } from './data/home-covers'
import { HomeLaunchContext, type HomeLaunchState } from './data/home-launch'
import type { HomeArtSettings, HomeCoverSettings } from '../../shared/ipc/contract'
import { LibraryViewContext, type LibraryViewState } from './data/library-view'
import { OpeningContext, useOpeningLoader } from './data/opening'
import { RunningContext, useRunningLoader } from './data/running'
import { useSplash } from './data/splash'
import { FocusManager } from './focus/focus-manager'
import { FocusProvider } from './focus/FocusProvider'
import { useInput } from './input/useInput'
import { createAppSounds } from './sound/app-sounds'
import { UiSoundsContext } from './sound/sound-context'
import { AchievementsScreen } from './screens/AchievementsScreen'
import { GameAchievementsScreen } from './screens/GameAchievementsScreen'
import { GameDetailsScreen } from './screens/GameDetailsScreen'
import { GameFormScreen } from './screens/GameFormScreen'
import { HomeScreen } from './screens/HomeScreen'
import { GameArtworkScreen } from './screens/GameArtworkScreen'
import { LibraryScreen } from './screens/LibraryScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import './screens/Screen.css'

function CurrentScreen({ route }: { route: Route }): React.JSX.Element {
  switch (route.name) {
    case 'home':
      return <HomeScreen />
    case 'library':
      return <LibraryScreen />
    case 'achievements':
      return <AchievementsScreen />
    case 'game':
      return <GameDetailsScreen key={route.id} id={route.id} from={route.from} />
    case 'gameForm':
      return <GameFormScreen key={route.id ?? 'new'} id={route.id} />
    case 'gameArtwork':
      return <GameArtworkScreen key={route.id} id={route.id} />
    case 'gameAchievements':
      return <GameAchievementsScreen key={route.id} id={route.id} />
    case 'settings':
      return <SettingsScreen />
  }
}

function App(): React.JSX.Element {
  const [sounds] = useState(() => createAppSounds())
  // It reports what the user did (move, confirm, back) for the sounds.
  const [manager] = useState(() => new FocusManager({ onCue: sounds.play }))
  const [route, setRoute] = useState<Route>({ name: 'home' })
  const games = useGamesLoader()
  // Survives navigation, resets on restart (PRODUCT.md §6.4).
  const [libraryView, setLibraryView] = useState<LibraryView>(DEFAULT_LIBRARY_VIEW)
  const libraryViewState = useMemo<LibraryViewState>(
    () => ({ view: libraryView, setView: setLibraryView }),
    [libraryView]
  )
  // A game that stops has new playtime and last-played values; refresh keeps focus in place.
  const running = useRunningLoader(games.refresh)
  const [achievementSort, setAchievementSort] = useState<AchievementSort>('recent')
  const achievementSortState = useMemo<AchievementSortState>(
    () => ({ sort: achievementSort, setSort: setAchievementSort }),
    [achievementSort]
  )
  const activity = useBackgroundActivityLoader()
  const opening = useOpeningLoader()
  // Steam scans (startup, "Atualizar biblioteca") add or change games.
  useEffect(() => window.equon.library.onChanged(games.refresh), [games.refresh])
  // The Library can sort by achievement percentage.
  useEffect(() => window.equon.achievements.onChanged(games.refresh), [games.refresh])

  const [systemMenuOpen, setSystemMenuOpen] = useState(false)
  const toggleSystemMenu = useCallback(() => {
    // Every opening starts at the first item.
    manager.forgetFocus(SYSTEM_MENU_SCOPE)
    setSystemMenuOpen((open) => !open)
  }, [manager])
  const systemMenu = useMemo<SystemMenuState>(
    () => ({ open: systemMenuOpen, toggle: toggleSystemMenu }),
    [systemMenuOpen, toggleSystemMenu]
  )

  // The image over the screen while a game opens: nothing below it can be seen, so nothing
  // below it reacts, and Back takes it away.
  const launchCoverUp = useRef(false)
  useEffect(
    () =>
      window.equon.games.onLaunchCoverChanged((active) => {
        launchCoverUp.current = active
        sounds.setLaunchCover(active)
      }),
    [sounds]
  )

  // Interface sounds: created once (the context never changes, so a dialog does not play its
  // sound again); off until Settings answers, silent while a game runs.
  // The Home background (D-25): read once, then Settings › Aparência keeps it up to date.
  const [homeArtSettings, setHomeArtSettings] = useState<HomeArtSettings>(DEFAULT_HOME_ART)
  const homeArt = useMemo<HomeArtState>(
    () => ({ settings: homeArtSettings, set: setHomeArtSettings }),
    [homeArtSettings]
  )
  // The Home covers (D-27): read once, then Settings › Aparência keeps them up to date.
  const [homeCoverSettings, setHomeCoverSettings] = useState<HomeCoverSettings>(DEFAULT_HOME_COVERS)
  const [showAllCovers, setShowAllCovers] = useState(false)
  const [openHomeFolder, setOpenHomeFolder] = useState<string | null>(null)
  const homeCovers = useMemo<HomeCoversState>(
    () => ({
      settings: homeCoverSettings,
      set: (settings) => {
        // Switching the limit again means it is wanted: "Mostrar todos" stops.
        if (settings.limited !== homeCoverSettings.limited) setShowAllCovers(false)
        setHomeCoverSettings(settings)
      },
      showAll: showAllCovers,
      setShowAll: setShowAllCovers,
      openFolder: openHomeFolder,
      setOpenFolder: setOpenHomeFolder
    }),
    [homeCoverSettings, showAllCovers, openHomeFolder]
  )
  // "Ignorar tela do jogo na home" (D-28): read once, then Settings › Sistema keeps it up to date.
  const [directLaunch, setDirectLaunch] = useState(false)
  const homeLaunch = useMemo<HomeLaunchState>(
    () => ({ directLaunch, set: setDirectLaunch }),
    [directLaunch]
  )
  useEffect(() => {
    void window.equon.settings.get().then(
      (info) => {
        sounds.setEnabled(info.uiSounds)
        setHomeArtSettings(info.homeArt)
        setHomeCoverSettings(info.homeCovers)
        setDirectLaunch(info.homeDirectLaunch)
      },
      () => {}
    )
  }, [sounds])
  useEffect(() => sounds.setGameRunning(running.ids.length > 0), [sounds, running.ids])

  // The opening screen (D-35): up until settings, games and the startup refresh are in; nothing
  // below it reacts meanwhile.
  const splash = useSplash(games.games.status !== 'loading')
  const splashUp = useRef(splash === 'up')
  useEffect(() => {
    splashUp.current = splash === 'up'
  }, [splash])

  const dispatch = useCallback(
    (action: Parameters<FocusManager['handle']>[0]) => {
      if (splashUp.current) return
      if (launchCoverUp.current) {
        if (action === 'back') void window.equon.games.cancelLaunchCover()
        return
      }
      // Above everything: it also opens over a dialog, which would stop the action.
      if (action === 'system') toggleSystemMenu()
      else manager.handle(action)
    },
    [manager, toggleSystemMenu]
  )
  useInput(dispatch)

  const navigation = useMemo<Navigation>(
    () => ({
      route,
      goToSection: (section) => {
        manager.forgetAllFocus()
        setRoute({ name: section })
      },
      // Going forward starts at the first item; back (below) returns to where it was.
      openGame: (id) => {
        manager.forgetFocus(`screen:game:${id}`)
        setRoute((r) => ({ name: 'game', id, from: currentSection(r) }))
      },
      openGameForm: (id) => {
        manager.forgetFocus('screen:game-form')
        setRoute((r) => formRoute(r, id))
      },
      openSettings: () => {
        manager.forgetFocus('screen:settings')
        setRoute(settingsRoute)
      },
      openGameAchievements: (id) => {
        manager.forgetFocus(`screen:game-achievements:${id}`)
        setRoute((r) => gameAchievementsRoute(r, id))
      },
      openGameArtwork: (id) => {
        manager.forgetFocus('screen:game-artwork')
        setRoute((r) => gameArtworkRoute(r, id))
      },
      back: () => setRoute(previousRoute),
      // Sections only change from the section screens themselves.
      stepSection: (delta) => {
        // Outside a section nothing changes, so the list below keeps its focus for "back".
        if (!isSectionRoute(route)) return
        manager.forgetAllFocus()
        setRoute((r) => (isSectionRoute(r) ? { name: stepSection(r.name, delta) } : r))
      }
    }),
    [route, manager]
  )

  return (
    <FocusProvider manager={manager}>
      <UiSoundsContext.Provider value={sounds}>
        <HomeArtContext.Provider value={homeArt}>
          <HomeCoversContext.Provider value={homeCovers}>
            <HomeLaunchContext.Provider value={homeLaunch}>
              <NavigationContext.Provider value={navigation}>
                <GamesContext.Provider value={games}>
                  <RunningContext.Provider value={running}>
                    <LibraryViewContext.Provider value={libraryViewState}>
                      <AchievementSortContext.Provider value={achievementSortState}>
                        <BackgroundActivityContext.Provider value={activity}>
                          <OpeningContext.Provider value={opening}>
                            <SystemMenuContext.Provider value={systemMenu}>
                              <ScreenErrorBoundary key={JSON.stringify(route)}>
                                <CurrentScreen route={route} />
                              </ScreenErrorBoundary>
                              {systemMenuOpen && (
                                <SystemMenu onClose={() => setSystemMenuOpen(false)} />
                              )}
                              <SplashScreen state={splash} />
                            </SystemMenuContext.Provider>
                          </OpeningContext.Provider>
                        </BackgroundActivityContext.Provider>
                      </AchievementSortContext.Provider>
                    </LibraryViewContext.Provider>
                  </RunningContext.Provider>
                </GamesContext.Provider>
              </NavigationContext.Provider>
            </HomeLaunchContext.Provider>
          </HomeCoversContext.Provider>
        </HomeArtContext.Provider>
      </UiSoundsContext.Provider>
    </FocusProvider>
  )
}

export default App
