// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { OfficeOrder } from '../../../model'
import type { LineEditing, LineSaved } from '../../../model/lines'
import LineEditor, { type EditorLine } from '../LineEditor.vue'

enableAutoUnmount(afterEach)

const order: OfficeOrder = {
  reference: '1042',
  invoiced: false,
  locationId: 'kitchen',
  location: { id: 'kitchen', name: 'Main kitchen', clientName: 'The hospital group' },
  placedBy: { name: 'Ana Ruiz', email: 'ana@example.com' },
  sentAt: '2026-11-25T15:00:00Z',
  deliveryDate: '2026-11-26',
  status: 'sent',
  revision: 3,
  lines: [],
  requests: [],
  note: '',
}
const milk: EditorLine = { target: { kind: 'product', productId: 'milk' }, name: 'Whole milk', unit: 'Gallon', quantity: 2000, unitPrice: 419 }

async function opened(result: LineSaved, saving = false) {
  const edit = vi.fn<LineEditing['edit']>().mockResolvedValue(result)
  const editing: LineEditing = { catalog: undefined, catalogFailed: false, allowed: true, saving, wantCatalog: vi.fn(), retryCatalog: vi.fn(), edit, add: vi.fn<LineEditing['add']>() }
  const wrapper = mount(LineEditor, { props: { order, editing }, global: { plugins: [i18n] }, attachTo: document.body })
  wrapper.vm.open(milk)
  await flushPromises()
  const press = async (name: string) => {
    await wrapper.findAll('dialog[open] button').find((button) => button.text().trim() === name)?.trigger('click')
    await flushPromises()
  }
  return { wrapper, edit, editing, press }
}

describe('the office changing a line', () => {
  it('saves the typed quantity against the order as it was opened, and closes', async () => {
    const { wrapper, edit, press } = await opened('saved')
    await wrapper.setProps({ order: { ...order, revision: 4 } })
    await press('5')
    await press('Save')
    expect(edit).toHaveBeenCalledWith(3, expect.objectContaining({ target: milk.target, quantity: 5000 }))
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
  })

  it.each([
    ['stale', i18n.global.t('office.edit.stale')],
    ['failed', i18n.global.t('office.edit.failed')],
  ] as const)('stays open and says why when it is %s', async (result, message) => {
    const { wrapper, press } = await opened(result)
    await press('5')
    await press('Save')
    expect(wrapper.find('dialog[open] [role="alert"]').text()).toBe(message)
  })

  it('does not save twice while a change is on its way', async () => {
    const { edit, press } = await opened('saved', true)
    await press('5')
    await press('Save')
    expect(edit).not.toHaveBeenCalled()
  })

  it('asks for the catalog only when a product is chosen', async () => {
    const { editing, press } = await opened('saved')
    expect(editing.wantCatalog).not.toHaveBeenCalled()
    await press('Substitute')
    expect(editing.wantCatalog).toHaveBeenCalledTimes(1)
  })
})
