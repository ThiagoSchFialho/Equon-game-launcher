// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/renderer/src/App'
import type { HomeCoverSettings } from '../../src/shared/ipc/contract'
import { installFakeApi, settingsInfo, summary } from './fake-api'

const press = (key: string): void => {
  act(() => {
    fireEvent.keyDown(window, { key })
  })
}
const focused = (): string | null =>
  document.querySelector('[data-focused="true"]')?.getAttribute('aria-label') ?? null
/** The shelf's items in order, the Settings shortcut left out. */
const shelf = (): string[] =>
  Array.from(
    document.querySelectorAll('.home-shelf__row .game-card:not(.home-shelf__shortcut)')
  ).map((card) => card.getAttribute('aria-label') ?? '')
const slotOf = (name: string): Element | null =>
  screen.getByRole('button', { name }).closest('.home-shelf__slot')
const line = (): HTMLElement | null => document.querySelector('.home-shelf__folder-line')
/** Where the folder line starts and ends from the focus, and whether its last game is focused. */
const lineSpan = (): string[] =>
  ['--rel-start', '--rel-end', '--end-current'].map(
    (name) => line()?.style.getPropertyValue(name) ?? ''
  )

// jsdom lays nothing out: each slot of the shelf gets its own place in a row, so left and right
// walk it as on screen.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement
  ) {
    const slot = this.closest('.home-shelf__slot')
    const index = slot?.parentElement ? Array.from(slot.parentElement.children).indexOf(slot) : -1
    const left = index * 100
    return { left, top: 0, width: index < 0 ? 0 : 80, height: index < 0 ? 0 : 80 } as DOMRect
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// The user's folders (D-43), as the migration made them of the Switch and PS2 games.
const switchFolder = { id: 1, name: 'Nintendo Switch' }
const ps2Folder = { id: 2, name: 'PlayStation 2' }
// The newest first on the Home: a higher id was played more recently (fake-api's summary).
const games = [
  summary(9, 'Tidebound', { origin: 'steam' }),
  summary(8, 'Ilha Perdida', { origin: 'yuzu', folder: switchFolder }),
  summary(7, 'Corrida', { origin: 'manual' }),
  summary(6, 'Floresta', { origin: 'yuzu', folder: switchFolder }),
  summary(5, 'Samurai', { origin: 'ps2', folder: ps2Folder })
]

const openHome = async (position: HomeCoverSettings['position'] = 'top'): Promise<void> => {
  installFakeApi(games, {
    settings: {
      get: async () => settingsInfo({ homeCovers: { size: 74, gap: 35, position, limited: false } })
    }
  })
  render(<App />)
  await waitFor(() => expect(focused()).toBe('Tidebound'))
}

/** From the first game, right to the Switch folder, then A. */
const openSwitch = (): void => {
  press('ArrowRight')
  expect(focused()).toBe('Nintendo Switch')
  press('Enter')
}

describe('"Em cima" folders (D-42, D-43)', () => {
  it('shows a folder instead of its games, as a mosaic of their covers', async () => {
    await openHome()
    expect(shelf()).toEqual(['Tidebound', 'Nintendo Switch', 'Corrida', 'PlayStation 2'])
    const folder = screen.getByRole('button', { name: 'Nintendo Switch' })
    expect(folder.getAttribute('aria-description')).toBe('Pasta com 2 jogos')
    expect(folder.getAttribute('aria-expanded')).toBe('false')
    // Four cells: its two games and two empty ones.
    expect(folder.querySelectorAll('.home-shelf__folder-cell')).toHaveLength(4)
    expect(folder.querySelectorAll('.artwork')).toHaveLength(2)
  })

  it('opens with A, its games after it and lower, the focus on the first one', async () => {
    await openHome()
    openSwitch()
    await waitFor(() =>
      expect(shelf()).toEqual([
        'Tidebound',
        'Nintendo Switch',
        'Ilha Perdida',
        'Floresta',
        'Corrida',
        'PlayStation 2'
      ])
    )
    expect(focused()).toBe('Ilha Perdida')
    expect(slotOf('Ilha Perdida')?.getAttribute('data-in-folder')).toBe('true')
    expect(slotOf('Floresta')?.getAttribute('data-in-folder')).toBe('true')
    expect(slotOf('Corrida')?.getAttribute('data-in-folder')).toBe('false')
    // Its name sits as much lower as the cover.
    await waitFor(() =>
      expect(document.querySelector('.home-shelf__name')?.textContent).toBe('Ilha Perdida')
    )
    expect(document.querySelector('.home-shelf__name')?.getAttribute('data-in-folder')).toBe('true')
  })

  it('draws a line over the open folder’s games, from the first to the last', async () => {
    await openHome()
    expect(line()).toBeNull()
    openSwitch()
    await waitFor(() => expect(focused()).toBe('Ilha Perdida'))
    // From the focused first game (0 from the focus) to the next one (1), which is small.
    expect(lineSpan()).toEqual(['0', '1', '0'])
    press('ArrowRight')
    expect(focused()).toBe('Floresta')
    expect(lineSpan()).toEqual(['-1', '0', '1'])
    press('Escape')
    await waitFor(() => expect(line()).toBeNull())
  })

  it('keeps the focus among its games until B, which closes it', async () => {
    await openHome()
    openSwitch()
    await waitFor(() => expect(focused()).toBe('Ilha Perdida'))
    // Neither past the first game, nor up, nor past the last one (owner decision).
    press('ArrowLeft')
    expect(focused()).toBe('Ilha Perdida')
    press('ArrowUp')
    expect(focused()).toBe('Ilha Perdida')
    press('ArrowRight')
    expect(focused()).toBe('Floresta')
    press('ArrowRight')
    expect(focused()).toBe('Floresta')
    expect(shelf()).toContain('Ilha Perdida')
    press('Escape')
    await waitFor(() => expect(shelf()).not.toContain('Floresta'))
    expect(focused()).toBe('Nintendo Switch')
    // Closed, the shelf walks as before.
    press('ArrowRight')
    expect(focused()).toBe('Corrida')
  })

  it('with the mouse, a click on the open folder closes it', async () => {
    await openHome()
    openSwitch()
    await waitFor(() => expect(focused()).toBe('Ilha Perdida'))
    const folder = screen.getByRole('button', { name: 'Nintendo Switch' })
    expect(folder.getAttribute('aria-expanded')).toBe('true')
    act(() => folder.click())
    await waitFor(() => expect(shelf()).not.toContain('Ilha Perdida'))
    expect(focused()).toBe('Nintendo Switch')
  })

  it('opening another folder, with the mouse, closes the open one', async () => {
    await openHome()
    openSwitch()
    await waitFor(() => expect(focused()).toBe('Ilha Perdida'))
    act(() => screen.getByRole('button', { name: 'PlayStation 2' }).click())
    await waitFor(() => expect(focused()).toBe('Samurai'))
    expect(shelf()).toEqual(['Tidebound', 'Nintendo Switch', 'Corrida', 'PlayStation 2', 'Samurai'])
  })

  it('comes back from a game page with the folder open and the focus on that game', async () => {
    await openHome()
    openSwitch()
    await waitFor(() => expect(focused()).toBe('Ilha Perdida'))
    press('Enter')
    await screen.findByRole('button', { name: 'Jogar' })
    press('Escape')
    await waitFor(() => expect(focused()).toBe('Ilha Perdida'))
    expect(shelf()).toContain('Floresta')
  })

  it('only on "Em cima": "Embaixo" still shows every game', async () => {
    await openHome('bottom')
    expect(shelf()).toEqual(['Tidebound', 'Ilha Perdida', 'Corrida', 'Floresta', 'Samurai'])
  })

  it('with the limit on, a folder is one of the 8 items (owner decision)', async () => {
    const played = (day: number): string => `2026-11-${String(day).padStart(2, '0')}T10:00:00Z`
    // Ten games of their own and two Switch games, the newest of which is the 6th most recent.
    const many = [
      ...[20, 19, 18, 17, 16, 14, 13, 12, 11, 10].map((day, i) =>
        summary(i + 1, `Jogo ${i + 1}`, { origin: 'steam', timeLastPlayed: played(day) })
      ),
      summary(21, 'Ilha Perdida', { timeLastPlayed: played(15), folder: switchFolder }),
      summary(22, 'Floresta', { timeLastPlayed: played(1), folder: switchFolder })
    ]
    installFakeApi(many, {
      settings: {
        get: async () =>
          settingsInfo({ homeCovers: { size: 74, gap: 35, position: 'top', limited: true } })
      }
    })
    render(<App />)
    await waitFor(() => expect(focused()).toBe('Jogo 1'))
    // Eleven items: the folder takes the 6th place, so only 7 games of their own fit.
    expect(shelf()).toEqual([
      'Jogo 1',
      'Jogo 2',
      'Jogo 3',
      'Jogo 4',
      'Jogo 5',
      'Nintendo Switch',
      'Jogo 6',
      'Jogo 7'
    ])
    act(() => screen.getByRole('button', { name: 'Mostrar todos os jogos' }).click())
    await waitFor(() => expect(focused()).toBe('Jogo 8'))
    expect(shelf()).toHaveLength(11)
  })
})
