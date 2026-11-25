// @vitest-environment happy-dom
import { enableAutoUnmount, mount, RouterLinkStub } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import LocationSwitch from '../LocationSwitch.vue'
import TopBar from '../TopBar.vue'

enableAutoUnmount(afterEach)

const kitchen = { id: 'kitchen', name: 'Main kitchen', clientName: 'Group' }
const cafeteria = { id: 'cafeteria', name: 'Cafeteria', clientName: 'Group' }

function location(props: { locations: (typeof kitchen)[]; oneOrder?: boolean }) {
  const stubs = { RouterLink: RouterLinkStub, ProfileMenu: true, LocationDialog: true }
  return mount(TopBar, { props: { title: 'Orders', location: kitchen, ...props }, global: { plugins: [i18n], stubs } }).getComponent(LocationSwitch)
}

describe('the location in the bar', () => {
  it('can be switched when there is another', () => {
    expect(location({ locations: [kitchen, cafeteria] }).find('button').exists()).toBe(true)
    expect(location({ locations: [kitchen] }).find('button').exists()).toBe(false)
  })

  it('is only named where the screen shows one order', () => {
    const one = location({ locations: [kitchen, cafeteria], oneOrder: true })
    expect(one.find('button').exists()).toBe(false)
    expect(one.text()).toBe('Main kitchen')
  })
})
