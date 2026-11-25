import { PDFDocument } from '@pdfme/pdf-lib'
import { describe, expect, it } from 'vitest'

import { buildDataset } from '@/prototype/fixtures'
import type { OfficeOrder } from '../../model'
import { prototypeInvoice } from '../prototypeInvoice'

const today = '2026-11-25'

function orders(): OfficeOrder[] {
  return (['demo', 'worst'] as const).flatMap((id) => {
    const { history, officeLocations } = buildDataset(id, today)
    return Object.values(history).flat().map((order) => ({ ...order, location: officeLocations.find(({ id: location }) => location === order.locationId)!, invoiced: true }))
  })
}

describe('the prototype’s invoice', () => {
  it('draws every invented order that has one, the worst case included', async () => {
    const billable = orders().filter((order) => order.status === 'delivered' && [...order.lines, ...order.requests].every((line) => line.quantity === 0 || (line.unitPrice ?? null) !== null))
    expect(billable.length).toBeGreaterThan(5)
    for (const order of billable) {
      const { number, pdf } = await prototypeInvoice(order)
      const read = await PDFDocument.load(await pdf.arrayBuffer())
      expect(read.getPageCount()).toBeGreaterThanOrEqual(2)
      expect(read.getTitle()).toMatch(new RegExp(`^\\d{4}-\\d{2}-\\d{2}_${number}_[A-Za-z0-9_-]+$`))
    }
  })

  it('refuses an order that has none yet', async () => {
    const sent = orders().find((order) => order.status === 'sent')!
    await expect(prototypeInvoice(sent)).rejects.toThrow('no invoice yet')
  })
})
