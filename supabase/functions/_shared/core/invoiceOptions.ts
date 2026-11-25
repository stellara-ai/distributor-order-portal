/**
 * What a business prints on its invoices. Stored as the business's settings and read
 * here, where anything missing or of the wrong type takes the default, so a typo can
 * never break an invoice. The invoice number, Bill To, Ship To, the Description column
 * and the total always print. Pure, no I/O.
 */

export const columnIds = ['quantity', 'itemCode', 'description', 'unit', 'priceEach', 'amount'] as const
export type ColumnId = (typeof columnIds)[number]

export const tableLineStyles = ['columns', 'grid', 'none'] as const
export type TableLines = (typeof tableLineStyles)[number]

export const colorModes = ['color', 'blackAndWhite'] as const
export type ColorMode = (typeof colorModes)[number]

const switches = ['showName', 'showAddress', 'showEmail', 'showPhone', 'showDate', 'showShipDate', 'showCopyLabels', 'showPageNumbers'] as const
type Switch = (typeof switches)[number]

export interface InvoiceOptions extends Record<Switch, boolean> {
  /** What names the first and the second copy. Off, both copies still print, without a name. */
  copyLabels: [string, string]
  /** Left to right. Description is always among them. */
  columns: ColumnId[]
  /** Lines between columns, between rows as well, or the outline only. */
  tableLines: TableLines
  /** Black and white draws in black and greys and keeps the table's heading light, to save toner. */
  colorMode: ColorMode
}

/** The layout of the first business's own invoices. */
export const defaultInvoiceOptions: InvoiceOptions = {
  showName: true,
  showAddress: true,
  showEmail: true,
  showPhone: true,
  showDate: true,
  showShipDate: true,
  showCopyLabels: false,
  showPageNumbers: true,
  copyLabels: ['Customer copy', 'Merchant copy'],
  columns: ['quantity', 'itemCode', 'description', 'priceEach', 'amount'],
  tableLines: 'columns',
  colorMode: 'blackAndWhite',
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
}

function readColumns(raw: unknown): ColumnId[] {
  const columns = Array.isArray(raw) ? [...new Set(raw.filter((id): id is ColumnId => oneOf(columnIds, id)))] : []
  if (columns.length === 0) return [...defaultInvoiceOptions.columns]
  if (!columns.includes('description')) columns.splice(Math.min(2, columns.length), 0, 'description')
  return columns
}

function readLabel(raw: unknown, index: 0 | 1): string {
  const label: unknown = Array.isArray(raw) ? raw[index] : undefined
  return typeof label === 'string' && label.trim() !== '' ? label.trim() : defaultInvoiceOptions.copyLabels[index]
}

export function readInvoiceOptions(raw: unknown): InvoiceOptions {
  const settings = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const options: InvoiceOptions = {
    ...defaultInvoiceOptions,
    copyLabels: [readLabel(settings.copyLabels, 0), readLabel(settings.copyLabels, 1)],
    columns: readColumns(settings.columns),
  }
  for (const key of switches) {
    const value = settings[key]
    if (typeof value === 'boolean') options[key] = value
  }
  if (oneOf(tableLineStyles, settings.tableLines)) options.tableLines = settings.tableLines
  if (oneOf(colorModes, settings.colorMode)) options.colorMode = settings.colorMode
  return options
}
