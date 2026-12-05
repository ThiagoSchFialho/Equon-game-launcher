import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ConnectionKind,
  DuplicateInfo,
  IgnoredSteamGameInfo,
  SecretKind,
  SettingsInfo,
  SteamSyncInfo,
  SystemInfo
} from '../../../shared/ipc/contract'
import appearanceIcon from '../assets/icons/appearance.svg'
import checkIcon from '../assets/icons/check-circle.svg'
import connectionsIcon from '../assets/icons/connections.svg'
import deleteIcon from '../assets/icons/delete.svg'
import editIcon from '../assets/icons/edit.svg'
import gamepadIcon from '../assets/icons/gamepad.svg'
import infoIcon from '../assets/icons/info.svg'
import settingsIcon from '../assets/icons/settings.svg'
import storageIcon from '../assets/icons/storage.svg'
import steamIcon from '../assets/icons/steam-white.svg'
import syncIcon from '../assets/icons/sync.svg'
import { currentSection, useNavigation } from '../app/navigation'
import { Button } from '../components/Button'
import { AppearanceSettings } from '../components/AppearanceSettings'
import { ChoiceDialog } from '../components/Dialog'
import { EmulatorsSettings } from '../components/EmulatorsSettings'
import { BackLink } from '../components/BackLink'
import { Footer, type Hint } from '../components/Footer'
import { FormRow } from '../components/FormRow'
import { IgnoredSteamGamesDialog } from '../components/IgnoredSteamGames'
import { OnScreenKeyboard } from '../components/OnScreenKeyboard'
import { StateMessage } from '../components/StateMessage'
import { StorageSettings } from '../components/StorageSettings'
import { SystemSettings } from '../components/SystemSettings'
import { useGames } from '../data/games'
import { clockTime, refreshText } from '../data/library-refresh'
import { useFocusable, useFocusManager, useScreenActions } from '../focus/focus-context'
import { prefersReducedMotion } from '../focus/focus-manager'
import { FocusScope } from '../focus/FocusProvider'
import type { Direction } from '../input/actions'
import { errorMessage, t } from '../strings'
import './SettingsScreen.css'

type Tab = 'connections' | 'emulators' | 'system' | 'appearance' | 'storage' | 'about'
/** In the order of the side list. */
const TABS: readonly Tab[] = [
  'connections',
  'emulators',
  'system',
  'appearance',
  'storage',
  'about'
]
type Overlay = { kind: 'steamId' } | { kind: 'secret'; secret: SecretKind; label: string }

const HINTS: Hint[] = [
  { button: 'A', label: t.hints.select },
  { button: 'B', label: t.hints.back }
]

/** Settings (mockup "settings ideas2"): Conexões, Emuladores, Sistema, Aparência, Armazenamento and Sobre. Keys never come back from main. */
export function SettingsScreen(): React.JSX.Element {
  const navigation = useNavigation()
  const manager = useFocusManager()
  const [tab, setTab] = useState<Tab>('connections')
  /**
   * Up and down inside the side list open the next tab at once (owner decision): no need to
   * press A. Past either end, the focus moves on as usual (the way back above the list).
   */
  const stepTab = (from: Tab, direction: Direction): boolean => {
    const index = TABS.indexOf(from)
    const next =
      direction === 'up' ? TABS[index - 1] : direction === 'down' ? TABS[index + 1] : undefined
    if (!next) return false
    setTab(next)
    manager.focus(`settings:tab:${next}`)
    return true
  }
  const [info, setInfo] = useState<SettingsInfo | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [errors, setErrors] = useState<Partial<Record<'steamId' | SecretKind, string>>>({})

  const load = useCallback(() => {
    window.equon.settings.get().then(
      (data) => {
        setLoadFailed(false)
        setInfo(data)
      },
      () => setLoadFailed(true)
    )
  }, [])
  useEffect(load, [load])

  /**
   * A on a tab opens it and enters its page, on the first item (owner decision). A page that
   * is still loading gets its first item when it appears, unless the user moved on meanwhile.
   */
  const contentRef = useRef<HTMLElement>(null)
  const [entering, setEntering] = useState<Tab | null>(null)
  const enterTab = (id: Tab): void => {
    setTab(id)
    setEntering(id)
  }
  useEffect(() => {
    if (entering === null) return
    let frame = 0
    let tries = 0
    const attempt = (): void => {
      const content = contentRef.current
      if (manager.focusedId !== `settings:tab:${entering}`) return setEntering(null)
      if (content && manager.focusFirstWithin(content)) return setEntering(null)
      // About one second for a page that loads its items (Emuladores, Armazenamento).
      if (++tries < 60) frame = requestAnimationFrame(attempt)
      else setEntering(null)
    }
    attempt()
    return () => cancelAnimationFrame(frame)
  }, [entering, manager])

  /**
   * The directions never cross between the tabs and the page (owner decision): A enters the
   * page and B comes back, so left and right cannot jump from one to the other.
   */
  useEffect(
    () =>
      manager.setMoveFilter('screen:settings', (from, to) => {
        const content = contentRef.current
        if (!content) return true
        return content.contains(from) === content.contains(to)
      }),
    [manager]
  )

  /**
   * B inside a page goes back to its tab; on a tab (or the way back) it leaves Settings
   * (owner decision).
   */
  useScreenActions({
    back: () => {
      const focused = manager.focusedId
      const inPage =
        focused !== null && focused !== 'settings:back' && !focused.startsWith('settings:tab:')
      if (inPage) manager.focus(`settings:tab:${tab}`)
      else navigation.back()
    }
  })

  let content: React.JSX.Element
  if (loadFailed) {
    content = (
      <StateMessage
        tone="error"
        message={t.settings.error}
        action={{ id: 'settings:retry', label: t.library.retry, onConfirm: load }}
      />
    )
  } else if (info === null) {
    content = <StateMessage message={t.settings.loading} />
  } else if (tab === 'connections') {
    content = (
      <Connections
        info={info}
        errors={errors}
        onChanged={setInfo}
        onEdit={setOverlay}
        onError={(field, message) => setErrors((e) => ({ ...e, [field]: message }))}
      />
    )
  } else if (tab === 'emulators') {
    content = <EmulatorsSettings />
  } else if (tab === 'system') {
    content = <SystemSettings info={info} onChanged={setInfo} />
  } else if (tab === 'appearance') {
    content = <AppearanceSettings info={info} onChanged={setInfo} />
  } else if (tab === 'storage') {
    content = <StorageSettings />
  } else {
    content = <About steamPath={info.steamPath} />
  }

  const save = async (
    field: 'steamId' | SecretKind,
    action: Promise<{ ok: true; data: SettingsInfo } | { ok: false; error: { code: string } }>
  ): Promise<void> => {
    setOverlay(null)
    const result = await action
    if (result.ok) {
      setInfo(result.data)
      setErrors((e) => ({ ...e, [field]: undefined }))
    } else {
      setErrors((e) => ({ ...e, [field]: errorMessage(result.error.code) }))
    }
  }

  return (
    <FocusScope id="screen:settings">
      <div className="screen">
        <main className="screen__main settings">
          <div className="settings__side">
            <BackLink
              id="settings:back"
              label={t.nav[currentSection(navigation.route)]}
              manualOnly
            />
            <nav className="settings__tabs" aria-label={t.settings.title}>
              <SettingsTab
                id="connections"
                icon={connectionsIcon}
                label={t.settings.tabs.connections}
                selected={tab === 'connections'}
                onSelect={enterTab}
                onStep={stepTab}
              />
              <SettingsTab
                id="emulators"
                icon={gamepadIcon}
                label={t.settings.tabs.emulators}
                selected={tab === 'emulators'}
                onSelect={enterTab}
                onStep={stepTab}
              />
              <SettingsTab
                id="system"
                icon={settingsIcon}
                label={t.settings.tabs.system}
                selected={tab === 'system'}
                onSelect={enterTab}
                onStep={stepTab}
              />
              <SettingsTab
                id="appearance"
                icon={appearanceIcon}
                label={t.settings.tabs.appearance}
                selected={tab === 'appearance'}
                onSelect={enterTab}
                onStep={stepTab}
              />
              <SettingsTab
                id="storage"
                icon={storageIcon}
                label={t.settings.tabs.storage}
                selected={tab === 'storage'}
                onSelect={enterTab}
                onStep={stepTab}
              />
              <SettingsTab
                id="about"
                icon={infoIcon}
                label={t.settings.tabs.about}
                selected={tab === 'about'}
                onSelect={enterTab}
                onStep={stepTab}
              />
            </nav>
          </div>
          <section className="settings__content" ref={contentRef}>
            <h1 className="settings__title">{t.settings.tabs[tab]}</h1>
            {content}
          </section>
        </main>
        <Footer hints={HINTS} showActivity />
      </div>

      {overlay?.kind === 'steamId' && (
        <OnScreenKeyboard
          title={t.settings.steamId}
          placeholder={t.settings.steamIdHint}
          initialValue={info?.steamId ?? ''}
          mode="number"
          maxLength={17}
          onCancel={() => setOverlay(null)}
          onDone={(value) => void save('steamId', window.equon.settings.setSteamId(value || null))}
        />
      )}
      {overlay?.kind === 'secret' && (
        <OnScreenKeyboard
          title={overlay.label}
          placeholder={t.settings.keyPlaceholder}
          initialValue=""
          mode="text"
          maxLength={128}
          onCancel={() => setOverlay(null)}
          onDone={(value) => {
            if (value.trim() === '') setOverlay(null)
            else void save(overlay.secret, window.equon.settings.setSecret(overlay.secret, value))
          }}
        />
      )}
    </FocusScope>
  )
}

function SettingsTab({
  id,
  icon,
  label,
  selected,
  onSelect,
  onStep
}: {
  id: Tab
  icon: string
  label: string
  selected: boolean
  onSelect: (tab: Tab) => void
  /** Up/down to the next tab, which opens at once; false past the ends. */
  onStep: (from: Tab, direction: Direction) => boolean
}): React.JSX.Element {
  const { setElement, focused, mouse } = useFocusable<HTMLButtonElement>(`settings:tab:${id}`, {
    onConfirm: () => onSelect(id),
    onDirection: (direction) => onStep(id, direction),
    autoFocus: id === 'connections'
  })
  return (
    <button
      ref={setElement}
      className="settings__tab"
      data-focused={focused}
      data-selected={selected}
      aria-current={selected ? 'page' : undefined}
      tabIndex={-1}
      {...mouse}
    >
      <img src={icon} alt="" />
      <span>{label}</span>
    </button>
  )
}

function Connections({
  info,
  errors,
  onChanged,
  onEdit,
  onError
}: {
  info: SettingsInfo
  errors: Partial<Record<'steamId' | SecretKind, string>>
  onChanged: (info: SettingsInfo) => void
  onEdit: (overlay: Overlay) => void
  onError: (field: SecretKind, message: string) => void
}): React.JSX.Element {
  const [refreshing, setRefreshing] = useState(info.refreshing)
  const [lastRefresh, setLastRefresh] = useState(info.lastRefresh)
  const [duplicates, setDuplicates] = useState<DuplicateInfo[]>([])
  const [reviewing, setReviewing] = useState(false)
  const loadDuplicates = useCallback(() => {
    void window.equon.library.duplicates().then(setDuplicates, () => {})
  }, [])
  useEffect(loadDuplicates, [loadDuplicates])
  const [ignored, setIgnored] = useState<IgnoredSteamGameInfo[]>([])
  const [showIgnored, setShowIgnored] = useState(false)
  const loadIgnored = useCallback(() => {
    void window.equon.library.ignored().then(
      (games) => {
        setIgnored(games)
        if (games.length === 0) setShowIgnored(false)
      },
      () => {}
    )
  }, [])
  useEffect(loadIgnored, [loadIgnored])

  const remove = (secret: SecretKind): void => {
    void window.equon.settings.setSecret(secret, null).then((result) => {
      if (result.ok) onChanged(result.data)
      else onError(secret, errorMessage(result.error.code))
    })
  }
  /**
   * The first thing of the tab brings the whole top into view, title included: "nearest"
   * would stop at the panel and leave the title cut (owner's report).
   */
  const library = useRef<HTMLDivElement>(null)
  const revealTop = (): void => {
    library.current?.closest('.settings__content')?.scrollTo?.({
      top: 0,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    })
  }
  const refresh = (): void => {
    setRefreshing(true)
    void window.equon.library
      .refresh()
      .then(setLastRefresh, () => {})
      .finally(() => {
        setRefreshing(false)
        loadDuplicates()
      })
  }

  return (
    <div className="settings__sections">
      {!info.secretsAvailable && (
        <p className="settings__warning" role="alert">
          {t.settings.secretsUnavailable}
        </p>
      )}

      {/* First: the action of this tab people use most (owner decision). */}
      <div className="settings__library" ref={library}>
        <div>
          <p className="settings__library-title">{t.settings.library}</p>
          <p className="settings__library-status" aria-live="polite">
            {refreshText(lastRefresh)}
          </p>
          {lastRefresh?.ownedError && (
            <p className="settings__library-status" role="alert">
              {ownedErrorText(lastRefresh.ownedError)}
            </p>
          )}
          {duplicates.length > 0 && (
            <p className="settings__library-duplicates">{t.duplicates.notice(duplicates.length)}</p>
          )}
          {ignored.length > 0 && (
            <p className="settings__library-status">{t.ignored.notice(ignored.length)}</p>
          )}
        </div>
        {ignored.length > 0 && (
          <Button
            id="settings:ignored"
            label={t.ignored.open}
            scroll="none"
            onFocus={revealTop}
            onConfirm={() => setShowIgnored(true)}
          >
            {t.ignored.open}
          </Button>
        )}
        {duplicates.length > 0 && (
          <Button
            id="settings:duplicates"
            label={t.duplicates.review}
            scroll="none"
            onFocus={revealTop}
            onConfirm={() => setReviewing(true)}
          >
            {t.duplicates.review}
          </Button>
        )}
        <Button
          id="settings:refresh"
          variant="primary"
          label={t.settings.refresh}
          unavailable={refreshing}
          scroll="none"
          onFocus={revealTop}
          onConfirm={refresh}
        >
          <img src={syncIcon} alt="" />
          {refreshing ? t.settings.refreshing : t.settings.refresh}
        </Button>
      </div>

      <h2 className="settings__group">
        <img src={steamIcon} alt="" />
        {t.settings.steam}
      </h2>
      <FormRow
        id="settings-steam-id"
        label={t.settings.steamId}
        placeholder={t.settings.steamIdPlaceholder}
        value={info.steamId}
        error={errors.steamId}
        onConfirm={() => onEdit({ kind: 'steamId' })}
      />
      <SecretRow
        id="steam-key"
        label={t.settings.steamKey}
        configured={info.steamApiKey}
        error={errors['steam-api-key']}
        onEdit={() =>
          onEdit({ kind: 'secret', secret: 'steam-api-key', label: t.settings.steamKey })
        }
        onRemove={() => remove('steam-api-key')}
      />
      <TestButton
        id="settings:test-steam"
        kind="steam"
        ready={info.steamApiKey && info.steamId !== null}
      />
      <p className="settings__sync">{syncText(info.lastSync)}</p>

      <h2 className="settings__group">{t.settings.steamGridDb}</h2>
      <SecretRow
        id="steamgriddb-key"
        label={t.settings.steamGridDbKey}
        configured={info.steamGridDbKey}
        error={errors['steamgriddb-api-key']}
        onEdit={() =>
          onEdit({
            kind: 'secret',
            secret: 'steamgriddb-api-key',
            label: t.settings.steamGridDbKey
          })
        }
        onRemove={() => remove('steamgriddb-api-key')}
      />
      <TestButton id="settings:test-steamgriddb" kind="steamgriddb" ready={info.steamGridDbKey} />

      <h2 className="settings__group">{t.settings.igdb}</h2>
      <SecretRow
        id="igdb-client-id"
        label={t.settings.igdbClientId}
        configured={info.igdbClientId}
        error={errors['igdb-client-id']}
        onEdit={() =>
          onEdit({ kind: 'secret', secret: 'igdb-client-id', label: t.settings.igdbClientId })
        }
        onRemove={() => remove('igdb-client-id')}
      />
      <SecretRow
        id="igdb-client-secret"
        label={t.settings.igdbClientSecret}
        configured={info.igdbClientSecret}
        error={errors['igdb-client-secret']}
        onEdit={() =>
          onEdit({
            kind: 'secret',
            secret: 'igdb-client-secret',
            label: t.settings.igdbClientSecret
          })
        }
        onRemove={() => remove('igdb-client-secret')}
      />
      <TestButton
        id="settings:test-igdb"
        kind="igdb"
        ready={info.igdbClientId && info.igdbClientSecret}
      />

      <h2 className="settings__group">{t.settings.theGamesDb}</h2>
      <SecretRow
        id="thegamesdb-key"
        label={t.settings.theGamesDbKey}
        configured={info.theGamesDbKey}
        error={errors['thegamesdb-api-key']}
        onEdit={() =>
          onEdit({
            kind: 'secret',
            secret: 'thegamesdb-api-key',
            label: t.settings.theGamesDbKey
          })
        }
        onRemove={() => remove('thegamesdb-api-key')}
      />
      <TestButton id="settings:test-thegamesdb" kind="thegamesdb" ready={info.theGamesDbKey} />

      {showIgnored && ignored.length > 0 && (
        <IgnoredSteamGamesDialog
          games={ignored}
          onChanged={loadIgnored}
          onClose={() => setShowIgnored(false)}
        />
      )}
      {reviewing && duplicates.length > 0 && (
        <DuplicateReview
          duplicate={duplicates[0]}
          onDone={() => {
            loadDuplicates()
            if (duplicates.length <= 1) setReviewing(false)
          }}
          onClose={() => setReviewing(false)}
        />
      )}
    </div>
  )
}

/** One candidate at a time; nothing is merged, the user decides (ARCHITECTURE.md §11). */
function DuplicateReview({
  duplicate,
  onDone,
  onClose
}: {
  duplicate: DuplicateInfo
  onDone: () => void
  onClose: () => void
}): React.JSX.Element {
  const { refresh: refreshGames } = useGames()
  const act = (action: Promise<unknown>): void => {
    void action.finally(() => {
      refreshGames()
      onDone()
    })
  }
  const id = duplicate.manualGameId
  return (
    <ChoiceDialog
      id={`duplicate-${id}`}
      title={t.duplicates.title}
      onClose={onClose}
      footer={
        <p className="dialog__message">
          {t.duplicates.message(duplicate.manualTitle, duplicate.steamTitle)}
        </p>
      }
      items={[
        {
          id: 'keep',
          label: t.duplicates.keep,
          onConfirm: () => act(window.equon.library.dismissDuplicate(id))
        },
        {
          id: 'hide',
          label: t.duplicates.hide,
          onConfirm: () => act(window.equon.games.setFlags(id, { hidden: true }))
        },
        {
          id: 'remove',
          label: t.duplicates.remove,
          tone: 'danger',
          separated: true,
          onConfirm: () => act(window.equon.games.remove(id))
        },
        { id: 'close', label: t.duplicates.close, onConfirm: onClose }
      ]}
    />
  )
}

function ownedErrorText(error: string): string {
  if (error === 'not-configured') return t.settings.ownedNotConfigured
  return t.settings.ownedFailed(
    (t.settings.testErrors[error] ?? t.settings.testErrors['invalid-response']).toLowerCase()
  )
}

/** A stored key: only "configured or not" is shown, never the value (D-04). */
function SecretRow({
  id,
  label,
  configured,
  error,
  onEdit,
  onRemove
}: {
  id: string
  label: string
  configured: boolean
  error?: string
  onEdit: () => void
  onRemove: () => void
}): React.JSX.Element {
  return (
    <div className="settings__secret-wrap">
      <div className="settings__secret">
        <div className="settings__secret-box" data-invalid={Boolean(error)}>
          <span>{label}</span>
          {configured ? (
            <span className="settings__configured">
              <img src={checkIcon} alt="" />
              {t.settings.configured}
            </span>
          ) : (
            <span className="settings__not-configured">{t.settings.notConfigured}</span>
          )}
        </div>
        <Button
          id={`settings:${id}:edit`}
          label={configured ? t.settings.change : t.settings.configure}
          onConfirm={onEdit}
        >
          <img src={editIcon} alt="" />
          {configured ? t.settings.change : t.settings.configure}
        </Button>
        {configured && (
          <Button id={`settings:${id}:remove`} label={t.settings.remove} onConfirm={onRemove}>
            <img src={deleteIcon} alt="" />
            <span className="settings__danger">{t.settings.remove}</span>
          </Button>
        )}
      </div>
      {error && (
        <p className="form-row__error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function syncText(sync: SteamSyncInfo | null): string {
  if (sync === null) return t.settings.sync.never
  if (sync.status === 'ok') {
    return t.settings.sync.ok(clockTime(sync.finishedAt), sync.games)
  }
  return t.settings.sync.failed(
    (
      t.settings.testErrors[sync.error ?? ''] ?? t.settings.testErrors['invalid-response']
    ).toLowerCase()
  )
}

/** One live request with the stored credentials; the result stays next to the button. */
function TestButton({
  id,
  kind,
  ready
}: {
  id: string
  kind: ConnectionKind
  ready: boolean
}): React.JSX.Element {
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  const test = (): void => {
    setTesting(true)
    setResult(null)
    void window.equon.settings
      .testConnection(kind)
      .then((outcome) => {
        if (!outcome.ok) {
          const text =
            t.settings.testErrors[outcome.error.code] ?? t.settings.testErrors['invalid-response']
          setResult({ ok: false, text })
        } else if (kind === 'steamgriddb') {
          setResult({ ok: true, text: t.settings.testOkGrid })
        } else if (kind === 'igdb') {
          setResult({ ok: true, text: t.settings.testOkIgdb })
        } else if (kind === 'thegamesdb') {
          setResult({ ok: true, text: t.settings.testOkTheGamesDb(outcome.data.remaining ?? 0) })
        } else {
          const name = outcome.data.personaName ?? ''
          setResult(
            outcome.data.gamesVisible
              ? { ok: true, text: t.settings.testOkSteam(name) }
              : { ok: false, text: t.settings.testPrivate(name) }
          )
        }
      })
      .catch(() => setResult({ ok: false, text: t.settings.testErrors.network }))
      .finally(() => setTesting(false))
  }

  const hint = {
    steam: t.settings.testNeedsConfig,
    steamgriddb: t.settings.testNeedsGridKey,
    igdb: t.settings.testNeedsIgdb,
    thegamesdb: t.settings.testNeedsGridKey
  }[kind]
  return (
    <div className="settings__test">
      <Button
        id={id}
        variant="primary"
        label={t.settings.test}
        unavailable={!ready || testing}
        onConfirm={test}
      >
        {testing ? t.settings.testing : t.settings.test}
      </Button>
      <span
        className="settings__test-note"
        data-tone={result ? (result.ok ? 'success' : 'error') : undefined}
        role={result && !result.ok ? 'alert' : undefined}
      >
        {result ? result.text : ready ? '' : hint}
      </span>
    </div>
  )
}

function About({ steamPath }: { steamPath: string | null }): React.JSX.Element {
  const [system, setSystem] = useState<SystemInfo | null>(null)
  useEffect(() => {
    void window.equon.app.getSystemInfo().then(setSystem, () => {})
  }, [])
  if (!system) return <StateMessage message={t.settings.loading} />
  const rows: [string, string][] = [
    [t.settings.about.version, system.appVersion],
    [t.settings.about.os, system.os],
    [t.settings.about.steamPath, steamPath ?? t.settings.about.steamNotFound],
    [t.settings.about.dataPath, system.dataPath],
    [t.settings.about.schema, String(system.schemaVersion)],
    [t.settings.about.electron, system.electron],
    [t.settings.about.chrome, system.chrome],
    [t.settings.about.node, system.node],
    // Credit for the sound pack (design/sounds/CREDITS.md).
    [t.settings.about.sounds, t.settings.about.soundsCredit]
  ]
  return (
    <dl className="settings__about">
      {rows.map(([label, value]) => (
        <div key={label} className="settings__about-row">
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
