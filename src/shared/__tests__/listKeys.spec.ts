// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, withDirectives } from 'vue'

import { nextRow, vListKeys } from '../listKeys'

describe('moving through a list by key', () => {
  it('goes down and up one row, stops at the ends, and Home and End go to them', () => {
    expect(nextRow('ArrowDown', 0, 3)).toBe(1)
    expect(nextRow('ArrowUp', 1, 3)).toBe(0)
    expect(nextRow('ArrowUp', 0, 3)).toBeUndefined()
    expect(nextRow('ArrowDown', 2, 3)).toBeUndefined()
    expect(nextRow('Home', 2, 3)).toBe(0)
    expect(nextRow('End', 0, 3)).toBe(2)
    expect(nextRow('ArrowDown', -1, 3)).toBe(0)
    expect(nextRow('ArrowDown', 0, 0)).toBeUndefined()
  })

  const List = (follow: boolean, opened: (name: string) => void) =>
    defineComponent({
      render: () =>
        h('div', [
          h('input', { id: 'field' }),
          withDirectives(h('ul', ['Details', 'Brand', 'Invoices'].map((name) => h('li', [h('button', { type: 'button', id: name, onClick: () => opened(name) }, name)]))), [[vListKeys, { follow }]]),
        ]),
    })

  it('moves the focus from row to row, and opens each one when it follows', async () => {
    const opened = vi.fn()
    const wrapper = mount(List(true, opened), { attachTo: document.body })
    const first = wrapper.get('#Details').element as HTMLElement
    first.focus()
    await wrapper.get('#Details').trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement?.id).toBe('Brand')
    expect(opened).toHaveBeenLastCalledWith('Brand')
    wrapper.unmount()
  })

  it('leaves typing alone', async () => {
    const opened = vi.fn()
    const wrapper = mount(List(false, opened), { attachTo: document.body })
    ;(wrapper.get('#field').element as HTMLElement).focus()
    await wrapper.get('#field').trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement?.id).toBe('field')
    expect(opened).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
