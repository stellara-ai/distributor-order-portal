// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { ClientBalance, OwedInvoiceLine } from '../../../../model/payments'
import ClientBalanceCard from '../ClientBalanceCard.vue'

enableAutoUnmount(afterEach)

const aging = { currentCents: 1000, overdue1to30Cents: 2500, overdue31to60Cents: 0, overdue61to90Cents: 0, overdue90PlusCents: 0 }
const place = (locationId: string, locationName: string, owedCents: number, overdueCents: number) => ({ ...aging, locationId, locationName, owedCents, overdueCents })
const balance: ClientBalance = {
  ...aging,
  clientId: 'c',
  clientName: 'Hospitals',
  owedCents: 3500,
  overdueCents: 2500,
  creditCents: 0,
  terms: { days: 30, own: false },
  locations: [place('north', 'North', 2500, 2500), place('south', 'South', 1000, 0)],
  billingContacts: [],
}
const invoice = (id: string, locationId: string, date: string, owedCents: number, daysOverdue: number): OwedInvoiceLine => ({
  id, number: id, date, dueOn: date, clientId: 'c', clientName: 'Hospitals', locationId, locationName: locationId, totalCents: owedCents, paidCents: 0, owedCents, daysOverdue, status: 'unpaid',
})
const invoices = [invoice('12', 'north', '2026-11-02', 1500, 5), invoice('9', 'north', '2026-10-30', 1000, 8), invoice('20', 'south', '2026-12-01', 1000, 0)]

describe("a client's balance", () => {
  it('opens a location when it is tapped', async () => {
    const card = mount(ClientBalanceCard, { props: { balance }, global: { plugins: [i18n] } })
    await card.findAll('button')[0]!.trigger('click')
    expect(card.emitted('place')).toEqual([['north']])
  })

  it("shows the open location's invoices still owed, oldest first, with how late each is, and none of another's", () => {
    const card = mount(ClientBalanceCard, { props: { balance, openPlace: 'north', invoices }, global: { plugins: [i18n] } })
    const rows = card.findAll('li li').map((row) => row.text())
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatch(/^Inv 9 · Oct 30\$10\.008 days late$/)
    expect(rows[1]).toMatch(/^Inv 12 · Nov 2\$15\.005 days late$/)
    expect(card.find('button[aria-expanded="true"]').text()).toContain('North')
  })
})
