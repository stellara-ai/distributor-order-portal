// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'

import { isHidden, useKeepFocusedVisible } from '../keepFocusedVisible'

const visible = { top: 0, height: 400 }

describe('a field and the keyboard', () => {
  it('is hidden behind the keyboard, or above what is visible', () => {
    expect(isHidden({ top: 100, bottom: 148 }, visible)).toBe(false)
    expect(isHidden({ top: 380, bottom: 428 }, visible)).toBe(true)
    expect(isHidden({ top: 2, bottom: 50 }, visible)).toBe(true)
    // The page scrolled down by 300: the field 500 from the top is in view.
    expect(isHidden({ top: 500, bottom: 548 }, { top: 300, height: 400 })).toBe(false)
  })
})

describe('keeping the focused field in view', () => {
  const scopes: ReturnType<typeof effectScope>[] = []
  afterEach(() => {
    for (const scope of scopes.splice(0)) scope.stop()
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  function install(coarse: boolean) {
    const viewport = Object.assign(new EventTarget(), { offsetTop: 0, height: 400 })
    const view = Object.assign(Object.create(window), {
      visualViewport: viewport,
      matchMedia: (query: string) => ({ matches: coarse && query === '(pointer: coarse)' }),
      requestAnimationFrame: (run: () => void) => (run(), 1),
      cancelAnimationFrame: () => undefined,
      document,
    }) as Window
    const scope = effectScope()
    scopes.push(scope)
    scope.run(() => useKeepFocusedVisible(view))
    return { viewport, scope }
  }

  function field(html: string, top: number) {
    document.body.innerHTML = html
    const input = document.querySelector<HTMLElement>('input, textarea')!
    vi.spyOn(input, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + 48 } as DOMRect)
    input.scrollIntoView = vi.fn()
    return input
  }

  it('scrolls a field the keyboard covers into view', () => {
    const { viewport } = install(true)
    const input = field('<textarea></textarea>', 380)
    input.focus()
    viewport.dispatchEvent(new Event('resize'))
    expect(input.scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
  })

  it('leaves a field that is in view, one that places itself, and anything without a touch screen', () => {
    install(true)
    const shown = field('<input type="text">', 100)
    shown.focus()
    expect(shown.scrollIntoView).not.toHaveBeenCalled()
    const own = field('<div data-keyboard="own"><input type="search"></div>', 380)
    own.focus()
    expect(own.scrollIntoView).not.toHaveBeenCalled()
  })

  it('does nothing with a mouse, and stops when the app closes', () => {
    install(false)
    const low = field('<input type="text">', 380)
    low.focus()
    expect(low.scrollIntoView).not.toHaveBeenCalled()
    const { scope } = install(true)
    scope.stop()
    const after = field('<input type="text">', 380)
    after.focus()
    expect(after.scrollIntoView).not.toHaveBeenCalled()
  })
})
