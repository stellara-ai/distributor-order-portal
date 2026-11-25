// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { Product } from '../../../model'
import ProductRow from '../ProductRow.vue'

enableAutoUnmount(afterEach)

const milk: Product = { id: 'milk', categoryId: 'dairy', name: { en: 'Whole milk', es: 'Leche entera' }, unit: { en: 'Gallon', es: 'Galón' }, unitPrice: 419 }

function row(props: { quantity: number; locked: boolean; heldNote?: string }) {
  return mount(ProductRow, { props: { product: milk, usualQuantity: 6000, editing: false, ...props }, global: { plugins: [i18n] } })
}

describe('a product in the list', () => {
  it('takes the usual quantity in one tap', async () => {
    const wrapper = row({ quantity: 0, locked: false })
    await wrapper.find('.olist-usual button').trigger('click')
    expect(wrapper.emitted('change')).toEqual([[6000]])
  })

  it.each([
    ['while a send is being settled', { quantity: 2000, locked: true }],
    ['when the office changed the line', { quantity: 2000, locked: false, heldNote: 'Changed by the office' }],
  ])('cannot be changed %s', async (_when, props) => {
    const wrapper = row(props)
    for (const button of wrapper.findAll('button')) {
      expect(button.attributes('disabled')).toBeDefined()
      await button.trigger('click')
    }
    expect(wrapper.emitted('change')).toBeUndefined()
  })
})
