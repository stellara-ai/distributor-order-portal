// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import ReorderList from '../ReorderList.vue'

enableAutoUnmount(afterEach)

const stops = [
  { id: 'a', name: 'Coral Gables Hospital', detail: '3100 Douglas Rd' },
  { id: 'b', name: 'Florida Medical Center', detail: '5000 W Oakland Park Blvd' },
]
const pointer = (type: string, clientY: number, pointerId = 1) => new PointerEvent(type, { bubbles: true, clientY, pointerId })

function list() {
  return mount(ReorderList, { props: { items: stops }, global: { plugins: [i18n] }, attachTo: document.body })
}
const held = (wrapper: ReturnType<typeof list>) => wrapper.findAll('li').some((row) => row.classes('shadow-float'))

describe('putting the stops in order by dragging', () => {
  it('lets go wherever the finger lifts, even off the stop it held', async () => {
    const wrapper = list()
    wrapper.findAll('li')[1]?.find('button').element.dispatchEvent(pointer('pointerdown', 300))
    window.dispatchEvent(pointer('pointermove', 200))
    await wrapper.vm.$nextTick()
    expect(held(wrapper)).toBe(true)
    // The finger lifts away from the handle, which may have lost it as the stop moved.
    document.body.dispatchEvent(pointer('pointerup', 200))
    await wrapper.vm.$nextTick()
    expect(held(wrapper)).toBe(false)
    expect(wrapper.emitted('reorder')).toEqual([[['b', 'a']]])
  })

  it('pays no heed to a second finger', async () => {
    const wrapper = list()
    wrapper.findAll('li')[0]?.find('button').element.dispatchEvent(pointer('pointerdown', 100))
    window.dispatchEvent(pointer('pointerup', 100, 2))
    await wrapper.vm.$nextTick()
    expect(held(wrapper)).toBe(true)
    window.dispatchEvent(pointer('pointercancel', 100))
    await wrapper.vm.$nextTick()
    expect(held(wrapper)).toBe(false)
    expect(wrapper.emitted('reorder')).toBeUndefined()
  })
})
