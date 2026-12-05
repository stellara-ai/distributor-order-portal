// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { revealOpened } from '../revealOpened'

/** A heading and the part it opened, the part's top and full height as given. */
function section(top: number, height: number) {
  const heading = document.createElement('button')
  const panel = document.createElement('div')
  document.body.append(heading, panel)
  heading.scrollIntoView = vi.fn()
  vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({ top, bottom: top } as DOMRect)
  Object.defineProperty(panel, 'scrollHeight', { value: height })
  return { heading, panel }
}

describe('a section opening near the bottom', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('brings its heading to the top when what opened would end out of sight', async () => {
    const { heading, panel } = section(window.innerHeight - 40, 300)
    await revealOpened(heading, () => panel)
    expect(heading.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }))
  })

  it('does not move one already in view', async () => {
    const { heading, panel } = section(100, 200)
    await revealOpened(heading, () => panel)
    expect(heading.scrollIntoView).not.toHaveBeenCalled()
  })

  it('counts the bar fixed at the foot of the page as out of sight', async () => {
    document.documentElement.style.setProperty('--bottom-chrome', '120px')
    const { heading, panel } = section(window.innerHeight - 200, 150)
    await revealOpened(heading, () => panel)
    expect(heading.scrollIntoView).toHaveBeenCalled()
    document.documentElement.style.removeProperty('--bottom-chrome')
  })
})
