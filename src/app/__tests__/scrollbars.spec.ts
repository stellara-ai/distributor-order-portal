import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { markScrolling } from '../scrollbars'

function scroller() {
  const marks = new Set<string>()
  return {
    setAttribute: (name: string) => marks.add(name),
    removeAttribute: (name: string) => marks.delete(name),
    get marked() {
      return marks.has('data-scrolling')
    },
  }
}

function pageWith(documentElement: ReturnType<typeof scroller>) {
  let listener: (event: { target: unknown }) => void = () => {}
  const page = {
    documentElement,
    addEventListener: (_type: string, added: typeof listener) => {
      listener = added
    },
  }
  markScrolling(page as unknown as Document)
  return { page, scroll: (target: unknown) => listener({ target }) }
}

describe('a scroll bar', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('shows while its list scrolls and goes a moment after it stops', () => {
    const list = scroller()
    const { scroll } = pageWith(scroller())
    scroll(list)
    expect(list.marked).toBe(true)
    vi.advanceTimersByTime(1000)
    expect(list.marked).toBe(false)
  })

  it('stays while the scrolling goes on', () => {
    const list = scroller()
    const { scroll } = pageWith(scroller())
    scroll(list)
    vi.advanceTimersByTime(600)
    scroll(list)
    vi.advanceTimersByTime(600)
    expect(list.marked).toBe(true)
  })

  it('shows only on what is scrolled, and on the page for the page itself', () => {
    const root = scroller()
    const list = scroller()
    const other = scroller()
    const { page, scroll } = pageWith(root)
    scroll(list)
    expect([root.marked, list.marked, other.marked]).toEqual([false, true, false])
    scroll(page)
    expect(root.marked).toBe(true)
  })
})
