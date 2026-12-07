// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import type { Permission } from '@core/permissions'

import { i18n } from '@/shared/i18n'
import NoAccessView from '../NoAccessView.vue'
import { refused } from '../noAccess'

enableAutoUnmount(afterEach)

const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
function says(missing: Permission[], language: 'en' | 'es' = 'en') {
  refused.value = missing
  i18n.global.locale.value = language
  return mount(NoAccessView, { global: { plugins: [i18n, router] } }).text()
}

describe('a screen the role does not open', () => {
  afterEach(() => {
    i18n.global.locale.value = 'en'
  })

  it('names the permission it lacks as Business → Roles does, in the reader\'s language', () => {
    expect(says(['payments.manage'])).toContain("Your role doesn't include Payments.")
    expect(says(['payments.manage'], 'es')).toContain('Su rol no incluye Pagos.')
  })

  it('names each that would do when any one opens it', () => {
    expect(says(['drive.open', 'loading.mark', 'deliveries.record'])).toMatch(/^No accessYour role needs .+, .+,? or .+\./)
  })

  it('says who can add it, and takes them back', () => {
    expect(says(['team.manage'])).toContain('Ask whoever gave you access to add it.')
    expect(says(['team.manage'])).toContain('Back')
  })
})
