// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import type { InvoiceStanding } from '@core/payments'

import { i18n } from '@/shared/i18n'
import InvoiceStandingLine from '../InvoiceStandingLine.vue'

enableAutoUnmount(afterEach)

const standing = (change: Partial<InvoiceStanding>): InvoiceStanding => ({ reference: '1043', status: 'unpaid', owedCents: 80615, dueOn: '2026-12-17', daysOverdue: 0, ...change })
const words = (change: Partial<InvoiceStanding>) => mount(InvoiceStandingLine, { props: { standing: standing(change) }, global: { plugins: [i18n] } }).text()

describe("an invoice's standing, as its location sees it", () => {
  it('says Paid, when it is due, or since when it is overdue, and what is left when part was paid', () => {
    expect(words({ status: 'paid', owedCents: 0 })).toBe('Paid')
    expect(words({})).toMatch(/^Due .*Dec 17$/)
    expect(words({ daysOverdue: 3 })).toMatch(/^Overdue since .*Dec 17$/)
    expect(words({ status: 'partly_paid', owedCents: 30000 })).toMatch(/Dec 17 · \$300\.00 still owed$/)
  })
})
