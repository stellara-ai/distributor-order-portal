// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'

import { swipeOutcome, useSwipeNav } from '../swipe'

describe('when a swipe moves on', () => {
  it('moves on past a quarter of the width, or on a flick, and stays otherwise', () => {
    expect(swipeOutcome({ dx: -120, width: 400, ms: 600 })).toBe('next')
    expect(swipeOutcome({ dx: 120, width: 400, ms: 600 })).toBe('previous')
    expect(swipeOutcome({ dx: -60, width: 400, ms: 600 })).toBe('stay')
    expect(swipeOutcome({ dx: -60, width: 400, ms: 100 })).toBe('next')
    expect(swipeOutcome({ dx: -20, width: 400, ms: 10 })).toBe('stay')
  })
})

describe('swiping between items', () => {
  const next = vi.fn()
  const previous = vi.fn()
  afterEach(() => vi.resetAllMocks())

  async function area(canNext = true) {
    const Area = defineComponent({
      setup() {
        const target = ref<HTMLElement>()
        useSwipeNav(target, { next, previous, canNext: () => canNext, canPrevious: () => true })
        return () => h('div', { ref: target, style: 'width: 400px' }, [h('input', { 'data-test': 'field' }), h('p', 'order')])
      },
    })
    const wrapper = mount(Area, { attachTo: document.body })
    const element = wrapper.element as HTMLElement
    Object.defineProperty(element, 'clientWidth', { value: 400 })
    element.setPointerCapture = () => undefined
    // It takes hold once the element is drawn.
    await nextTick()
    return { wrapper, element }
  }

  function swipe(target: Element, from: number, to: number, { type = 'touch', y = 0 } = {}) {
    const event = (name: string, x: number, dy = 0) =>
      target.dispatchEvent(new PointerEvent(name, { bubbles: true, pointerType: type, isPrimary: true, pointerId: 1, clientX: x, clientY: 300 + dy }))
    event('pointerdown', from)
    event('pointermove', from + (to - from) / 2, y / 2)
    event('pointermove', to, y)
    event('pointerup', to, y)
  }

  it('goes to the next on a swipe left, the previous on a swipe right', async () => {
    const { element } = await area()
    expect(element.style.touchAction).toBe('pan-y')
    swipe(element, 300, 100)
    expect(next).toHaveBeenCalledOnce()
    swipe(element, 100, 300)
    expect(previous).toHaveBeenCalledOnce()
  })

  it('leaves a scroll, a mouse, a field and the screen’s edge alone', async () => {
    const { wrapper, element } = await area()
    swipe(element, 300, 260, { y: 200 })
    swipe(element, 300, 100, { type: 'mouse' })
    swipe(wrapper.find('[data-test="field"]').element, 300, 100)
    swipe(element, 10, 250)
    expect(next).not.toHaveBeenCalled()
    expect(previous).not.toHaveBeenCalled()
  })

  it('stays on the last one', async () => {
    const { element } = await area(false)
    swipe(element, 300, 100)
    expect(next).not.toHaveBeenCalled()
  })
})
