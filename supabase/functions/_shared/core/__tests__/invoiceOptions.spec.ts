import { describe, expect, it } from 'vitest'

import { defaultInvoiceOptions, readInvoiceOptions } from '../invoiceOptions.ts'

describe('a business’s invoice settings', () => {
  it.each([undefined, null, 'x', 3, [], {}])('take the defaults when there is nothing to read (%j)', (raw) => {
    expect(readInvoiceOptions(raw)).toEqual(defaultInvoiceOptions)
  })

  it('leave the copies without a name unless the business asks for one, in its own words', () => {
    expect(readInvoiceOptions({}).showCopyLabels).toBe(false)
    expect(readInvoiceOptions({ showCopyLabels: true }).copyLabels).toEqual(['Customer copy', 'Merchant copy'])
    expect(readInvoiceOptions({ copyLabels: ['  White ', ''] }).copyLabels).toEqual(['White', 'Merchant copy'])
  })

  it('ignore what is misspelled or of the wrong type', () => {
    expect(readInvoiceOptions({ showName: 'no', tableLines: 'dots', colorMode: 1, extra: true })).toEqual(defaultInvoiceOptions)
  })

  it('keep the business’s columns and order, each once, and always the description', () => {
    expect(readInvoiceOptions({ columns: ['amount', 'amount', 'nope', 'quantity'] }).columns).toEqual(['amount', 'quantity', 'description'])
    expect(readInvoiceOptions({ columns: ['nope'] }).columns).toEqual(defaultInvoiceOptions.columns)
  })

  it('never hand out the defaults themselves to be changed', () => {
    readInvoiceOptions({}).columns.push('unit')
    expect(defaultInvoiceOptions.columns).not.toContain('unit')
  })
})
