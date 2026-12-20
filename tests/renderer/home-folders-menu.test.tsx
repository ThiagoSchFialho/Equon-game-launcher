// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/renderer/src/App'
import type { EquonApi, GameSummary, HomeCoverSettings } from '../../src/shared/ipc/contract'
import { installFakeApi, settingsInfo, summary } from './fake-api'

const press = (key: string): void => {
  act(() => {
    fireEvent.keyDown(window, { key })
  })
}
const type = (text: string): void => {
  for (const key of text) press(key)
}
const clickText = async (text: string): Promise<void> => {
  const element = await screen.findByText(text, { selector: '.choice__label' })
  act(() => (element.closest('button') as HTMLElement).click())
}
const focused = (): string | null =>
  document.querySelector('[data-focused="true"]')?.getAttribute('aria-label') ??
  document.querySelector('[data-focused="true"] .choice__label')?.textContent ??
  null
const labels = (): (string | null)[] =>
  [...document.querySelectorAll('.choice__label')].map((label) => label.textContent)
/** The "Em cima" shelf's items in order, the Settings shortcut left out. */
const shelf = (): string[] =>
  Array.from(
    document.querySelectorAll('.home-shelf__row .game-card:not(.home-shelf__shortcut)')
  ).map((card) => card.getAttribute('aria-label') ?? '')

// jsdom lays nothing out: each slot of the shelf gets its own place in a row.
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

const switchFolder = { id: 1, name: 'Nintendo Switch' }
const ps2Folder = { id: 2, name: 'PlayStation 2' }
// The newest first on the Home: a higher id was played more recently (fake-api's summary).
const library = (): GameSummary[] => [
  summary(9, 'Tidebound'),
  summary(8, 'Ilha Perdida', { folder: switchFolder }),
  summary(7, 'Corrida'),
  summary(6, 'Floresta', { folder: switchFolder }),
  summary(5, 'Samurai', { folder: ps2Folder })
]

const openHome = async (
  games: GameSummary[] = library(),
  position: HomeCoverSettings['position'] = 'top',
  homeFolders: Partial<EquonApi['homeFolders']> = {}
): Promise<EquonApi> => {
  const api = installFakeApi(games, {
    homeFolders,
    settings: {
      get: async () => settingsInfo({ homeCovers: { size: 74, gap: 35, position, limited: false } })
    }
  })
  render(<App />)
  await waitFor(() => expect(focused()).toBe(games[0]?.title))
  return api
}

/** From the first game, right to the folder, then A: the focus on its first game. */
const openFolder = async (name: string, steps: number, first: string): Promise<void> => {
  for (let i = 0; i < steps; i++) press('ArrowRight')
  expect(focused()).toBe(name)
  press('Enter')
  await waitFor(() => expect(focused()).toBe(first))
}

const openMenu = async (title: string): Promise<void> => {
  press('m')
  await screen.findByRole('dialog', { name: title })
}

describe('"Adicionar à pasta" and "Remover da pasta" (D-43)', () => {
  it('come after "Ocultar jogo"; "Remover da pasta" only for a game in a folder', async () => {
    await openHome(library(), 'center')
    await openMenu('Tidebound')
    expect(labels().slice(0, 3)).toEqual([
      'Marcar como zerado',
      'Ocultar jogo',
      'Adicionar à pasta'
    ])
    expect(labels()).not.toContain('Remover da pasta')
    press('Escape')
    press('ArrowRight')
    await openMenu('Ilha Perdida')
    expect(labels().slice(0, 4)).toEqual([
      'Marcar como zerado',
      'Ocultar jogo',
      'Adicionar à pasta',
      'Remover da pasta'
    ])
  })

  it('are only on a Home cover: not in the Library nor on the game page (owner decision)', async () => {
    await openHome(library(), 'center')
    // The game page, opened from the Home.
    press('ArrowRight')
    press('Enter')
    await screen.findByText('Sobre o jogo')
    await openMenu('Ilha Perdida')
    expect(labels()).toContain('Marcar como zerado')
    expect(labels()).not.toContain('Adicionar à pasta')
    expect(labels()).not.toContain('Remover da pasta')
    press('Escape')
    press('Escape')
    await waitFor(() => expect(focused()).toBe('Ilha Perdida'))
    // The Library.
    press('e')
    await screen.findByText('5 jogos')
    press('m')
    await screen.findByRole('dialog')
    expect(labels()).toContain('Marcar como zerado')
    expect(labels()).not.toContain('Adicionar à pasta')
    expect(labels()).not.toContain('Remover da pasta')
  })

  it('lists "Criar nova pasta" and the other folders, alphabetically', async () => {
    const games = [
      ...library(),
      summary(4, 'Arena', { folder: { id: 3, name: 'Ação' } }),
      summary(3, 'Oculto', { hidden: true, folder: { id: 4, name: 'Zumbis' } })
    ]
    await openHome(games, 'center')
    press('ArrowRight')
    await openMenu('Ilha Perdida')
    await clickText('Adicionar à pasta')
    await screen.findByRole('dialog', { name: 'Adicionar à pasta' })
    // Not "Nintendo Switch", which it is in; a hidden game's folder too.
    expect(labels()).toEqual(['Criar nova pasta', 'Ação', 'PlayStation 2', 'Zumbis'])
    expect(focused()).toBe('Criar nova pasta')
    // B goes back to the menu, on the item that opened the list.
    press('Escape')
    await screen.findByRole('dialog', { name: 'Ilha Perdida' })
    expect(focused()).toBe('Adicionar à pasta')
  })

  it('"Criar nova pasta": the keyboard names it, the game goes in, and the focus follows it', async () => {
    const api = await openHome()
    expect(shelf()).toEqual(['Tidebound', 'Nintendo Switch', 'Corrida', 'PlayStation 2'])
    await openMenu('Tidebound')
    await clickText('Adicionar à pasta')
    await clickText('Criar nova pasta')
    await screen.findByRole('dialog', { name: 'Nome da pasta' })
    type('Favoritos')
    press('Enter')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.homeFolders.create).toHaveBeenCalledWith('Favoritos', 9)
    // A folder in the game's place, focused.
    await waitFor(() =>
      expect(shelf()).toEqual(['Favoritos', 'Nintendo Switch', 'Corrida', 'PlayStation 2'])
    )
    await waitFor(() => expect(focused()).toBe('Favoritos'))
  })

  it('B on the keyboard goes back to the list, creating nothing', async () => {
    const api = await openHome(library(), 'center')
    await openMenu('Tidebound')
    await clickText('Adicionar à pasta')
    await clickText('Criar nova pasta')
    await screen.findByRole('dialog', { name: 'Nome da pasta' })
    press('Escape')
    await screen.findByRole('dialog', { name: 'Adicionar à pasta' })
    expect(api.homeFolders.create).not.toHaveBeenCalled()
  })

  it('a name already taken is explained in the list', async () => {
    const create = vi.fn<EquonApi['homeFolders']['create']>(async () => ({
      ok: false,
      error: { code: 'duplicate-name', field: 'name' }
    }))
    await openHome(library(), 'center', { create })
    await openMenu('Tidebound')
    await clickText('Adicionar à pasta')
    await clickText('Criar nova pasta')
    await screen.findByRole('dialog', { name: 'Nome da pasta' })
    type('Nintendo Switch')
    press('Enter')
    expect(await screen.findByText('Já existe uma pasta com este nome.')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Adicionar à pasta' })).toBeTruthy()
  })

  it('another folder moves the game: one folder at most (owner decision)', async () => {
    const api = await openHome()
    await openFolder('Nintendo Switch', 1, 'Ilha Perdida')
    await openMenu('Ilha Perdida')
    await clickText('Adicionar à pasta')
    await clickText('PlayStation 2')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.homeFolders.moveGame).toHaveBeenCalledWith(2, 8)
    // Out of "Nintendo Switch", which closes and keeps Floresta; the newest of "PlayStation 2",
    // which takes its place and the focus.
    await waitFor(() =>
      expect(shelf()).toEqual(['Tidebound', 'PlayStation 2', 'Corrida', 'Nintendo Switch'])
    )
    await waitFor(() => expect(focused()).toBe('PlayStation 2'))
  })

  it('"Remover da pasta" takes the game out at once; the last one deletes the folder', async () => {
    const api = await openHome()
    await openFolder('PlayStation 2', 3, 'Samurai')
    await openMenu('Samurai')
    await clickText('Remover da pasta')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.homeFolders.removeGame).toHaveBeenCalledWith(5)
    // The folder is gone, and the game shows on its own, focused.
    await waitFor(() =>
      expect(shelf()).toEqual(['Tidebound', 'Nintendo Switch', 'Corrida', 'Samurai'])
    )
    await waitFor(() => expect(focused()).toBe('Samurai'))
  })

  it('out of the open folder that keeps other games, the folder closes and the focus follows', async () => {
    await openHome()
    await openFolder('Nintendo Switch', 1, 'Ilha Perdida')
    await openMenu('Ilha Perdida')
    await clickText('Remover da pasta')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // On its own now, in its place; "Nintendo Switch" keeps Floresta, closed.
    await waitFor(() =>
      expect(shelf()).toEqual([
        'Tidebound',
        'Ilha Perdida',
        'Corrida',
        'Nintendo Switch',
        'PlayStation 2'
      ])
    )
    await waitFor(() => expect(focused()).toBe('Ilha Perdida'))
  })

  it('a failed removal is explained in the menu, which stays open', async () => {
    const removeGame = vi.fn<EquonApi['homeFolders']['removeGame']>(async () => ({
      ok: false,
      error: { code: 'not-found' }
    }))
    await openHome(library(), 'center', { removeGame })
    press('ArrowRight')
    await openMenu('Ilha Perdida')
    await clickText('Remover da pasta')
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Não foi possível salvar a alteração.'
    )
    expect(screen.getByRole('dialog', { name: 'Ilha Perdida' })).toBeTruthy()
  })
})
