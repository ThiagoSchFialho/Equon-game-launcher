// IPC contract shared by main, preload and renderer.
// Keep this file free of runtime dependencies: the sandboxed preload bundles it
// and cannot load npm packages.

export const IpcChannel = {
  appGetInfo: 'app:get-info',
  appGetSystemInfo: 'app:get-system-info',
  appListDrives: 'app:list-drives',
  appGameSizes: 'app:game-sizes',
  appGameFolderSize: 'app:game-folder-size',
  appIsFullscreen: 'app:is-fullscreen',
  appToggleFullscreen: 'app:toggle-fullscreen',
  appClaimFocus: 'app:claim-focus',
  appShutdown: 'app:shutdown',
  appQuit: 'app:quit',
  libraryRefresh: 'library:refresh',
  settingsGet: 'settings:get',
  settingsSetSteamId: 'settings:set-steam-id',
  settingsSetSecret: 'settings:set-secret',
  settingsSetStartFullscreen: 'settings:set-start-fullscreen',
  settingsSetOpenAtLogin: 'settings:set-open-at-login',
  settingsSetUiSounds: 'settings:set-ui-sounds',
  settingsSetHomeDirectLaunch: 'settings:set-home-direct-launch',
  settingsSetHomeArt: 'settings:set-home-art',
  settingsSetHomeCovers: 'settings:set-home-covers',
  settingsTestConnection: 'settings:test-connection',
  libraryDuplicates: 'library:duplicates',
  libraryDismissDuplicate: 'library:dismiss-duplicate',
  libraryIgnored: 'library:ignored',
  libraryUnignore: 'library:unignore',
  activityCurrent: 'activity:current',
  achievementsOverview: 'achievements:overview',
  achievementsGame: 'achievements:game',
  achievementsSyncAll: 'achievements:sync-all',
  achievementsSyncGame: 'achievements:sync-game',
  achievementsStatus: 'achievements:status',
  achievementsEnsureIcons: 'achievements:ensure-icons',
  artworkSearch: 'artwork:search',
  igdbSearch: 'igdb:search',
  igdbGame: 'igdb:game',
  igdbApplyArtwork: 'igdb:apply-artwork',
  artworkEditBegin: 'artwork-edit:begin',
  artworkEditEnd: 'artwork-edit:end',
  artworkEditFromFile: 'artwork-edit:from-file',
  artworkEditFromIgdb: 'artwork-edit:from-igdb',
  artworkEditGridAssets: 'artwork-edit:grid-assets',
  artworkEditFromGrid: 'artwork-edit:from-grid',
  artworkEditSteamChoices: 'artwork-edit:steam-choices',
  artworkEditFromSteam: 'artwork-edit:from-steam',
  artworkEditTheGamesDbSearch: 'artwork-edit:thegamesdb-search',
  artworkEditTheGamesDbImages: 'artwork-edit:thegamesdb-images',
  artworkEditFromTheGamesDb: 'artwork-edit:from-thegamesdb',
  artworkEditSave: 'artwork-edit:save',
  gamesList: 'games:list',
  gamesGet: 'games:get',
  gamesGetEditable: 'games:get-editable',
  gamesCreate: 'games:create',
  gamesUpdate: 'games:update',
  gamesUpdateSteam: 'games:update-steam',
  gamesRemove: 'games:remove',
  gamesRemoveSteam: 'games:remove-steam',
  gamesLaunch: 'games:launch',
  gamesInstallSteam: 'games:install-steam',
  gamesUninstallSteam: 'games:uninstall-steam',
  gamesCancelLaunchCover: 'games:cancel-launch-cover',
  gamesRunning: 'games:running',
  gamesSetFlags: 'games:set-flags',
  originsList: 'origins:list',
  originsCreate: 'origins:create',
  originsRename: 'origins:rename',
  originsRemove: 'origins:remove',
  homeFoldersCreate: 'home-folders:create',
  homeFoldersMoveGame: 'home-folders:move-game',
  homeFoldersRemoveGame: 'home-folders:remove-game',
  emulatorsList: 'emulators:list',
  emulatorsSet: 'emulators:set',
  emulatorsSetRomDirectory: 'emulators:set-rom-directory',
  emulatorsRemove: 'emulators:remove',
  filesList: 'files:list',
  filesPickNative: 'files:pick-native',
  filesThumbnail: 'files:thumbnail'
} as const

export type IpcChannel = (typeof IpcChannel)[keyof typeof IpcChannel]

/** Events main sends to the renderer. */
export const IpcEvent = {
  /** Payload: ids of the games currently running. */
  gamesRunningChanged: 'games:running-changed',
  /** Payload: whether the image that covers the screen while a game opens is up. */
  launchCoverChanged: 'games:launch-cover-changed',
  /** No payload: games were added or changed by a library scan. */
  libraryChanged: 'library:changed',
  /** No payload: achievement data, sync progress or icons changed. */
  achievementsChanged: 'achievements:changed',
  /** Payload: the current BackgroundActivity, or null when nothing is running. */
  activityChanged: 'activity:changed'
} as const

export interface AppInfo {
  name: string
  version: string
}

/** Settings › Armazenamento: one disk of this PC. */
export interface DriveInfo {
  /** "C:" */
  letter: string
  /** The name given in Windows; null when it has none. */
  label: string | null
  removable: boolean
  totalBytes: number
  freeBytes: number
}

/**
 * How much one installed game takes and on which drive (Settings › Armazenamento, D-34).
 * `exact`: Steam's manifest or the ROM file; `approx`: the executable's folder, summed;
 * `pending`: that folder is still to be summed (app:game-folder-size); `unknown`: no size (a
 * .url shortcut, a system folder, a read failure).
 */
export interface GameSizeInfo {
  gameId: number
  title: string
  /** "C:"; null when the drive is not known. */
  drive: string | null
  bytes: number | null
  kind: 'exact' | 'approx' | 'pending' | 'unknown'
  /** The sum stopped at its limit: at least `bytes`. */
  truncated: boolean
  /** Another game is in the same folder: on the drive it counts once. */
  shared: boolean
}

/** Settings › Sobre. */
export interface SystemInfo {
  appVersion: string
  electron: string
  chrome: string
  node: string
  /** e.g. "Windows 11 Pro (10.0.26300)". */
  os: string
  dataPath: string
  /** PRAGMA user_version. */
  schemaVersion: number
}

/** Result of the last Steam library scan. */
export interface LibraryRefreshInfo {
  status: 'complete' | 'partial' | 'failed'
  /** 'steam-not-found', 'libraryfolders-unreadable', 'library-unreadable' or null. */
  reason: string | null
  added: number
  missing: number
  unknown: number
  /** Possible duplicates found (review arrives in Phase 6c). */
  duplicates: number
  /** Why owned games could not be read ('not-configured', 'private-profile'…); null when read. */
  ownedError: string | null
  /** ISO-8601 UTC */
  finishedAt: string
}

export type SecretKind =
  | 'steam-api-key'
  | 'steamgriddb-api-key'
  | 'igdb-client-id'
  | 'igdb-client-secret'
  | 'thegamesdb-api-key'

/** Last Steam playtime sync (GetOwnedGames, once per launcher start). */
export interface SteamSyncInfo {
  status: 'ok' | 'failed'
  /** 'not-configured', 'invalid-key', 'private-profile', 'network'… or null. */
  error: string | null
  /** Games updated. */
  games: number
  /** ISO-8601 UTC */
  finishedAt: string
}

export type TrophyTier = 'bronze' | 'silver' | 'gold'

export interface TrophyTotals {
  platine: number
  gold: number
  silver: number
  bronze: number
}

/** One line of the achievements overview. */
export interface AchievementGameSummary {
  id: number
  title: string
  originName: string
  hidden: boolean
  /** ISO-8601 UTC */
  timeLastPlayed: string | null
  artwork: ArtworkKind[]
  artworkVersion: string | null
  unlocked: number
  total: number
  /** 0–100, never rounded up to look complete. */
  percent: number
  platinum: boolean
}

export interface AchievementsOverview {
  /** Platinum games plus unlocked achievements (owner decision, Phase 7). */
  total: number
  trophies: TrophyTotals
  games: AchievementGameSummary[]
  /** No Steam game was synced yet: the list is empty for that reason. */
  neverSynced: boolean
}

export interface AchievementItem {
  id: number
  name: string
  description: string | null
  /** ISO-8601 UTC */
  unlockedAt: string | null
  /** Null when unknown, never 0 for missing data. */
  globalPercent: number | null
  tier: TrophyTier
  iconCached: boolean
}

export interface GameAchievements {
  id: number
  title: string
  /** A Steam game: its page offers "Sincronizar conquistas" (owner decision). */
  syncable: boolean
  /** 'none': the game has no achievements, which is not an error. */
  status: 'ready' | 'none' | 'never-synced'
  /** The last sync of this game failed: the data below is the last known good. */
  stale: boolean
  unlockedCount: number
  total: number
  /** Null when no achievement is known. */
  percent: number | null
  platinum: boolean
  trophies: TrophyTotals
  unlocked: AchievementItem[]
  locked: AchievementItem[]
}

export interface AchievementSyncStatus {
  running: boolean
  done: number
  total: number
  failures: { title: string; reason: string }[]
  /** ISO-8601 UTC of the last finished full sync in this run. */
  lastRun: string | null
}

/** A Steam game found by a scan whose title matches a manual game (never merged automatically). */
export interface DuplicateInfo {
  manualGameId: number
  manualTitle: string
  steamTitle: string
}

/** A Steam game the user removed with an exception (D-26). */
export interface IgnoredSteamGameInfo {
  steamAppId: number
  title: string
  /** ISO-8601 UTC */
  ignoredAt: string
}

/** A SteamGridDB game offered in the manual-game artwork search. */
export interface SteamGridDbGameInfo {
  id: number
  name: string
  year: number | null
}

/** Successful "Testar conexão". */
export interface ConnectionTest {
  /** Steam profile name; null for the other connections. */
  personaName: string | null
  /** False when the Steam profile hides game details (playtime cannot sync). */
  gamesVisible: boolean
  /** TheGamesDB: requests left this month (D-40); absent for the other connections. */
  remaining?: number
}

/** Settings › Conexões › "Testar conexão". */
export type ConnectionKind = 'steam' | 'steamgriddb' | 'igdb' | 'thegamesdb'

/** Settings › Conexões and Sistema. Secrets are never sent: only whether they are set. */
/** "Mostrar arte do jogo como background" and how it looks (D-25). */
export interface HomeArtSettings {
  enabled: boolean
  /** Level 0 to HOME_ART_BLUR_MAX. */
  blur: number
  /** Percent, 0 to HOME_ART_DIM_MAX in steps of HOME_ART_DIM_STEP. */
  dim: number
}
export const HOME_ART_BLUR_MAX = 10
export const HOME_ART_DIM_MAX = 90
export const HOME_ART_DIM_STEP = 10

/** "Capas da home" (D-27): size and spacing are levels, the position one of three. */
export interface HomeCoverSettings {
  /** HOME_COVER_MIN to HOME_COVER_MAX. */
  size: number
  /** HOME_COVER_MIN to HOME_COVER_MAX. */
  gap: number
  position: HomeCoverPosition
  /** "Limitar quantidade de jogos na home" (D-31): at most HOME_GAMES_LIMIT games. */
  limited: boolean
}
/** How many games the Home shows with "Limitar quantidade de jogos na home" (owner decision). */
export const HOME_GAMES_LIMIT = 12
/**
 * With "Em cima" the limit is 8 items, a folder counting as one (D-42); first 10 (owner decisions).
 * "Mostrar todos os jogos" after them shows every game until the launcher closes, without
 * changing the setting (owner decision).
 */
export const TOP_HOME_GAMES_LIMIT = 8

/** The longest name of a Home folder (D-43); core/domain/home-folder.ts checks the same. */
export const HOME_FOLDER_NAME_MAX = 40
/** In the order they are offered, the order of the screen: top, middle, bottom. */
export const HOME_COVER_POSITIONS = ['top', 'center', 'bottom'] as const
export type HomeCoverPosition = (typeof HOME_COVER_POSITIONS)[number]
export const HOME_COVER_MIN = 1
export const HOME_COVER_MAX = 100

export interface SettingsInfo {
  steamId: string | null
  steamApiKey: boolean
  steamGridDbKey: boolean
  igdbClientId: boolean
  igdbClientSecret: boolean
  theGamesDbKey: boolean
  /** False when Windows cannot encrypt (safeStorage); secrets cannot be saved then. */
  secretsAvailable: boolean
  /** Steam folder found by the last scan; null = not found (yet). */
  steamPath: string | null
  refreshing: boolean
  lastRefresh: LibraryRefreshInfo | null
  lastSync: SteamSyncInfo | null
  startFullscreen: boolean
  /** "Sons da interface": feedback sounds on navigation and actions. */
  uiSounds: boolean
  /** "Ignorar tela do jogo na home": A on a Home cover starts the game (D-28). */
  homeDirectLaunch: boolean
  /** Configurações › Aparência: the focused game's art behind the Home screen (D-25). */
  homeArt: HomeArtSettings
  /** Configurações › Aparência › "Capas da home" (D-27). */
  homeCovers: HomeCoverSettings
  /** As Windows reports it, so turning it off in the Task Manager shows here. */
  openAtLogin: boolean
  /** False when unpackaged: it would register the bare Electron binary. */
  openAtLoginAvailable: boolean
}

/** Mirrors the domain artwork kinds (a test keeps them in sync). */
export const ARTWORK_KINDS = [
  'cover_square',
  'cover_portrait',
  'logo',
  'background',
  'header',
  'launch',
  'home'
] as const
export type ArtworkKind = (typeof ARTWORK_KINDS)[number]

/** Privileged scheme that serves cached artwork; the renderer never sees file paths. */
export const ARTWORK_SCHEME = 'equon-art'

/** Cached icon of an achievement (locked or unlocked art), served by the same privileged scheme. */
export function achievementIconUrl(achievementId: number, locked: boolean): string {
  return `${ARTWORK_SCHEME}://achievement/${achievementId}/${locked ? 'locked' : 'unlocked'}`
}

/**
 * `version` changes when the game's art is replaced: same address, new file, and
 * Chromium would keep showing the image it already has.
 */
export function artworkUrl(gameId: number, kind: ArtworkKind, version?: string | null): string {
  const url = `${ARTWORK_SCHEME}://game/${gameId}/${kind}`
  return version ? `${url}?v=${encodeURIComponent(version)}` : url
}

/** The art "Editar artes" handles; the header keeps coming from its sources. */
export const ARTWORK_EDIT_KINDS = [
  'cover_portrait',
  'cover_square',
  'logo',
  'background',
  'launch',
  'home'
] as const
export type ArtworkEditKind = (typeof ARTWORK_EDIT_KINDS)[number]

/** 16:9 kinds the Steam (store background and screenshots) and TheGamesDB galleries can fill. */
export const STEAM_GALLERY_KINDS = ['background', 'launch', 'home'] as const
export type SteamGalleryKind = (typeof STEAM_GALLERY_KINDS)[number]

/** Preview of an image chosen but not saved yet. */
export function draftArtworkUrl(kind: ArtworkEditKind, version: number): string {
  return `${ARTWORK_SCHEME}://draft/${kind}?v=${version}`
}

/** Thumbnail of a SteamGridDB image, brought by main: the renderer never reaches the network. */
export function gridThumbnailUrl(assetId: number): string {
  return `${ARTWORK_SCHEME}://grid/${assetId}`
}

/** Thumbnail of a TheGamesDB fanart, also brought by main (D-40). */
export function theGamesDbThumbnailUrl(imageId: number): string {
  return `${ARTWORK_SCHEME}://thegamesdb/${imageId}`
}

/** Thumbnail of a Steam background choice, also brought by main. */
export function steamChoiceThumbnailUrl(choiceId: number): string {
  return `${ARTWORK_SCHEME}://steam/${choiceId}`
}

/** One background Steam offers for a game; its addresses stay in main. */
export interface SteamChoiceInfo {
  id: number
  /** The store's own background, not a screenshot. */
  store: boolean
}

export interface ArtworkDraftInfo {
  /** Tells the browser this preview is a new image. */
  version: number
}

/** A game on TheGamesDB, for "Editar artes" (D-40). */
export interface TheGamesDbGameInfo {
  id: number
  name: string
  year: number | null
}

/** One 16:9 fanart or screenshot of TheGamesDB; its addresses stay in main. Size null: not reported. */
export interface TheGamesDbImageInfo {
  id: number
  screenshot: boolean
  width: number | null
  height: number | null
}

/** One image of the SteamGridDB gallery; its addresses stay in main. */
export interface GridAssetInfo {
  id: number
  width: number
  height: number
}

/** Expected failures come back as data so the UI can explain them (codes, not text). */
export interface AppError {
  code: string
  /** Form field the error refers to, when there is one. */
  field?: string
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError }

/** A game as shown in Home and Library (hidden ones included; the views filter them). */
export interface GameSummary {
  id: number
  /** The name shown: the user's own (D-38), else the game's title. */
  title: string
  /** The game's own title when the user gave it another name, for the search; else null. */
  originalTitle: string | null
  origin: string
  originName: string
  installed: boolean | null
  /** Minutes. */
  playtime: number
  /** ISO-8601 UTC */
  timeLastPlayed: string | null
  beated: boolean
  hidden: boolean
  /** Kinds with cached artwork. */
  artwork: ArtworkKind[]
  /** Changes when any of this game's art is replaced. */
  artworkVersion: string | null
  /** 0–100 of the known achievements; null when none are known (not the same as 0). */
  achievementPercent: number | null
  /** The user's Home folder it is in (D-43), or null; a game is in one at most. */
  folder: HomeFolderInfo | null
}

/** A folder the user made for the "Em cima" Home (D-43). */
export interface HomeFolderInfo {
  id: number
  name: string
}

export interface AchievementSummary {
  total: number
  unlocked: number
  platinum: boolean
}

export interface GameDetails extends GameSummary {
  description: string | null
  developer: string | null
  /** YYYY-MM-DD */
  releaseDate: string | null
  requiredAge: string | null
  genres: string[]
  /** null when no achievement is known for the game. */
  achievements: AchievementSummary | null
  /** Non-Steam game the user can edit and remove. */
  editable: boolean
  /** Play can be offered (launchIssue is null). */
  launchable: boolean
  /** Why Play is unavailable, or null. */
  launchIssue: LaunchIssue | null
}

export type LaunchIssue =
  | 'not-installed'
  | 'install-unknown'
  | 'no-config'
  | 'emulator-missing'
  /** Steam is installing, updating or repairing the game. */
  | 'steam-busy'

export interface GameFlagsInput {
  hidden?: boolean
  beated?: boolean
}

export interface OriginInfo {
  key: string
  name: string
  builtin: boolean
}

/** A supported emulator and the executable configured for it (§3.12). */
export interface EmulatorInfo {
  key: string
  name: string
  /** Origin of the games it runs. */
  origin: string
  romExtensions: string[]
  /** null = not configured. */
  executablePath: string | null
  /** Folder whose loose whole games (.nsp/.xci, .iso/.chd/...) become games; null when not set. */
  romDirectory: string | null
}

/** Add/edit form of a non-Steam game. Paths are untrusted and re-validated in main. */
export interface ManualGameForm {
  title: string
  description: string | null
  developer: string | null
  /** YYYY-MM-DD */
  releaseDate: string | null
  /** 'L', '10', '12', '14', '16', '18' or null (not informed). */
  requiredAge: string | null
  /** Minutes played elsewhere. */
  playtimeOffset: number
  origin: string
  /** .exe or .url; empty for emulator games. */
  executablePath: string
  /** ROM of an emulator game (Yuzu, PCSX2); null otherwise. */
  romPath: string | null
  arguments: string[]
  workingDirectory: string | null
  /** Genres from IGDB, when filled from it; a game that already has genres keeps them. */
  genres?: string[]
  /** A new background image to import; null keeps the current one. */
}

/** What a Steam game's form edits (owner decision); everything else comes from Steam. */
export type SteamGameForm = Pick<
  ManualGameForm,
  'description' | 'developer' | 'releaseDate' | 'requiredAge' | 'genres'
> & {
  /** The name the user gives the game (D-38); empty goes back to Steam's name. */
  title: string
}

/** A Steam game comes with origin 'steam' and no launch fields; only its details are edited. */
export interface EditableGame {
  id: number
  form: ManualGameForm
}

export type PickKind = 'executable' | 'game' | 'emulator' | 'rom' | 'image' | 'directory'

export interface BrowserEntry {
  name: string
  path: string
  type: 'directory' | 'file'
}

export interface BrowserListing {
  /** null = the starting view (drives and known folders). */
  path: string | null
  parent: string | null
  entries: BrowserEntry[]
  truncated: boolean
}

export interface IgdbGameInfo {
  id: number
  name: string
  year: number | null
  developer: string | null
}

/** What the form fills from IGDB. The description comes in English; genres in Portuguese. */
export interface IgdbGameFill {
  name: string
  summary: string | null
  releaseDate: string | null
  developer: string | null
  genres: string[]
  requiredAge: string | null
}

/** Background work the top bar reports. */
/** `roms`: games from an emulator's ROM folder being filled from IGDB. */
export type BackgroundTask = 'achievements' | 'library' | 'roms' | 'metadata' | 'artwork'

export interface BackgroundActivity {
  task: BackgroundTask
  done: number
  /** 0 when there is no count to show. */
  total: number
}

/** API exposed to the renderer as `window.equon`. */
export interface EquonApi {
  app: {
    getInfo(): Promise<AppInfo>
    getSystemInfo(): Promise<SystemInfo>
    /** Settings › Armazenamento. */
    listDrives(): Promise<Result<DriveInfo[]>>
    /** Every installed game with its drive and the sizes known at once (D-34). */
    gameSizes(): Promise<GameSizeInfo[]>
    /** Sums one game's folder; null when the game is gone. */
    gameFolderSize(id: number): Promise<GameSizeInfo | null>
    isFullscreen(): Promise<boolean>
    /** Resolves with the new state. */
    toggleFullscreen(): Promise<boolean>
    /** Brings the launcher to the front, unless a game is running. Resolves with whether it did. */
    claimFocus(): Promise<boolean>
    /** Turns the computer off. Takes no arguments: main runs one fixed command. */
    shutdown(): Promise<Result<null>>
    quit(): Promise<null>
  }
  igdb: {
    search(term: string): Promise<Result<IgdbGameInfo[]>>
    game(id: number): Promise<Result<IgdbGameFill | null>>
    /** After saving a game filled from IGDB: downloads what it does not have yet. */
    applyArtwork(gameId: number, igdbGameId: number): Promise<Result<ArtworkKind[]>>
  }
  activity: {
    current(): Promise<BackgroundActivity | null>
    /** Subscribes to changes; returns the unsubscribe function. */
    onChanged(listener: (activity: BackgroundActivity | null) => void): () => void
  }
  library: {
    /** Scans Steam again (also done at startup); concurrent calls share one scan. */
    refresh(): Promise<LibraryRefreshInfo>
    /** Possible duplicates found by the last scans, still to review. */
    duplicates(): Promise<DuplicateInfo[]>
    /** "Manter os dois": removes the candidate from the review list. */
    dismissDuplicate(manualGameId: number): Promise<void>
    /** Steam games removed with an exception (D-26), by title. */
    ignored(): Promise<IgnoredSteamGameInfo[]>
    /** Takes the game off the exceptions; it comes back on the user's next refresh. */
    unignore(steamAppId: number): Promise<Result<null>>
    /** Subscribes to library changes from scans; returns the unsubscribe function. */
    onChanged(listener: () => void): () => void
  }
  achievements: {
    overview(): Promise<AchievementsOverview>
    /** null when the game does not exist. */
    game(id: number): Promise<GameAchievements | null>
    /** Explicit full sync; resolves when it ends. Concurrent calls share one run. */
    syncAll(): Promise<AchievementSyncStatus>
    /** Only this game, from its achievements page; the change event refreshes it. */
    syncGame(id: number): Promise<Result<null>>
    status(): Promise<AchievementSyncStatus>
    /** Downloads the missing icons of a game; the change event reports progress. */
    ensureIcons(id: number): Promise<void>
    onChanged(listener: () => void): () => void
  }
  artwork: {
    /** SteamGridDB name search for a manual game (needs the key). */
    search(term: string): Promise<Result<SteamGridDbGameInfo[]>>
  }
  /** "Editar artes": images wait in main until save; end drops what was not saved. */
  artworkEdit: {
    begin(gameId: number): Promise<void>
    end(): Promise<void>
    fromFile(gameId: number, kind: ArtworkEditKind, path: string): Promise<Result<ArtworkDraftInfo>>
    /** igdbGameId null: a Steam game, found by its App ID. */
    fromIgdb(
      gameId: number,
      kind: ArtworkEditKind,
      igdbGameId: number | null
    ): Promise<Result<ArtworkDraftInfo>>
    /** gridGameId null: a Steam game, found by its App ID. */
    gridAssets(
      gameId: number,
      kind: ArtworkEditKind,
      gridGameId: number | null
    ): Promise<Result<GridAssetInfo[]>>
    fromGrid(
      gameId: number,
      kind: ArtworkEditKind,
      assetId: number
    ): Promise<Result<ArtworkDraftInfo>>
    /** For the background or launch image of a Steam game: its store background and screenshots. */
    steamChoices(gameId: number): Promise<Result<SteamChoiceInfo[]>>
    fromSteam(
      gameId: number,
      kind: SteamGalleryKind,
      choiceId: number
    ): Promise<Result<ArtworkDraftInfo>>
    /** Name search on TheGamesDB, on the platform of the game's origin (D-40). */
    theGamesDbSearch(gameId: number, term: string): Promise<Result<TheGamesDbGameInfo[]>>
    /** The 16:9 fanart, then a few 16:9 screenshots, of the TheGamesDB game the user chose. */
    theGamesDbImages(gameId: number, theGamesDbId: number): Promise<Result<TheGamesDbImageInfo[]>>
    fromTheGamesDb(
      gameId: number,
      kind: SteamGalleryKind,
      imageId: number
    ): Promise<Result<ArtworkDraftInfo>>
    save(gameId: number, remove: ArtworkEditKind[]): Promise<Result<null>>
  }
  settings: {
    get(): Promise<SettingsInfo>
    setSteamId(steamId: string | null): Promise<Result<SettingsInfo>>
    /** null removes the secret. The value goes to main once and is never returned. */
    setSecret(kind: SecretKind, value: string | null): Promise<Result<SettingsInfo>>
    /** Takes effect the next time the launcher opens. */
    setStartFullscreen(enabled: boolean): Promise<Result<SettingsInfo>>
    setOpenAtLogin(enabled: boolean): Promise<Result<SettingsInfo>>
    setUiSounds(enabled: boolean): Promise<Result<SettingsInfo>>
    setHomeDirectLaunch(enabled: boolean): Promise<Result<SettingsInfo>>
    /** Only what changed; the rest stays. */
    setHomeArt(changes: Partial<HomeArtSettings>): Promise<Result<SettingsInfo>>
    /** Only what changed, like setHomeArt. */
    setHomeCovers(changes: Partial<HomeCoverSettings>): Promise<Result<SettingsInfo>>
    /** One live request with the stored credentials. */
    testConnection(kind: ConnectionKind): Promise<Result<ConnectionTest>>
  }
  games: {
    list(): Promise<GameSummary[]>
    get(id: number): Promise<GameDetails | null>
    getEditable(id: number): Promise<EditableGame | null>
    create(form: ManualGameForm): Promise<Result<{ id: number }>>
    update(id: number, form: ManualGameForm): Promise<Result<{ id: number }>>
    updateSteam(id: number, form: SteamGameForm): Promise<Result<{ id: number }>>
    remove(id: number): Promise<Result<null>>
    /**
     * Removes a Steam game from Equon, never from the account (D-26). With `ignore` it becomes
     * an exception and is not added again.
     */
    removeSteam(id: number, ignore: boolean): Promise<Result<null>>
    launch(id: number): Promise<Result<null>>
    /** Opens Steam's own window; the user answers there. */
    installSteam(id: number): Promise<Result<null>>
    /** Opens Steam's own confirmation; the user answers there. */
    uninstallSteam(id: number): Promise<Result<null>>
    running(): Promise<number[]>
    /** Manual flags; works for every origin and is never touched by sync. */
    setFlags(id: number, flags: GameFlagsInput): Promise<Result<null>>
    /** Subscribes to running-game changes; returns the unsubscribe function. */
    onRunningChanged(listener: (runningGameIds: number[]) => void): () => void
    /** Takes the opening image off the screen; a game already started goes on. */
    cancelLaunchCover(): Promise<void>
    onLaunchCoverChanged(listener: (active: boolean) => void): () => void
  }
  /**
   * The user's Home folders (D-43). Each game's folder comes with games.list; a folder exists
   * only while it has a game, so the last one out deletes it.
   */
  homeFolders: {
    /** A new folder with this game in it, out of its old one; the name must be new, case ignored. */
    create(name: string, gameId: number): Promise<Result<HomeFolderInfo>>
    /** Puts the game in this folder, out of the one it was in. */
    moveGame(folderId: number, gameId: number): Promise<Result<null>>
    /** Takes the game out of its folder. */
    removeGame(gameId: number): Promise<Result<null>>
  }
  origins: {
    list(): Promise<OriginInfo[]>
    create(name: string): Promise<Result<OriginInfo>>
    rename(key: string, name: string): Promise<Result<OriginInfo>>
    remove(key: string): Promise<Result<null>>
  }
  emulators: {
    list(): Promise<EmulatorInfo[]>
    set(key: string, executablePath: string): Promise<Result<EmulatorInfo>>
    /** null removes the folder; its games stay. Saving a folder adds its ROMs in the background. */
    setRomDirectory(key: string, directory: string | null): Promise<Result<null>>
    remove(key: string): Promise<Result<null>>
  }
  files: {
    /** null lists the starting view (drives and known folders). */
    list(path: string | null, kind: PickKind): Promise<Result<BrowserListing>>
    /** Native Windows dialog (mouse/keyboard); null when cancelled. */
    pickNative(kind: PickKind): Promise<string | null>
    /**
     * A small preview of an image file the browser just listed, as a PNG data URL; null when
     * there is none (not an image, not in a listed folder, unreadable).
     */
    thumbnail(path: string): Promise<string | null>
  }
}
