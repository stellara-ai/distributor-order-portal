/**
 * What the notice after Confirm, or after a new delivery day, says: whether it worked, and for which orders. One
 * order reads "Main kitchen · Tomorrow"; several, from "Confirm all ready", "4 orders".
 */
export interface ConfirmedNotice {
  /** `notAllowed`: refused, because the person's role does not allow it. `changed`: refused, because the kitchen changed the order since the office saw it. `moved`: its delivery day was changed. `undoUnknown`: no answer came, so it may have been undone. `undoChanged`: the order changed meanwhile. */
  kind: 'confirmed' | 'failed' | 'notAllowed' | 'changed' | 'moved' | 'undone' | 'undoFailed' | 'undoUnknown' | 'undoChanged' | 'undoExpired' | PaymentNoticeKind
  references: string[]
  /** A payment recorded: the one its Undo reverses. */
  paymentId?: string
  /** What the second line says, already in the person's language. */
  label: string
  /** Changes with every confirmation, so a second one restarts the notice's time. */
  id: number
  /** A confirmation: until when Undo works, the earliest of a batch. Already past when the business invoices with no wait. */
  until?: string
}

/** `paid`: a payment was recorded; Undo reverses it as a mistake. `paidUndone`: it was. `paidUndoFailed`: it was not, and Undo stays. */
export type PaymentNoticeKind = 'paid' | 'paidUndone' | 'paidUndoFailed'

/** A confirmation (one order or a batch) that can be taken back. */
export type Undoable = Pick<ConfirmedNotice, 'references' | 'label'>

/** Whether a confirmation can still be taken back from its notice. */
export function offersUndo({ kind, until }: Pick<ConfirmedNotice, 'kind' | 'until'>, now: number): boolean {
  if (kind === 'undoFailed' || kind === 'paidUndoFailed') return true
  return (kind === 'confirmed' || kind === 'paid') && (until === undefined || Date.parse(until) > now)
}

/** It worked: nothing is left for the person to do, so the notice may go by itself. */
export function isSettled({ kind }: Pick<ConfirmedNotice, 'kind'>): boolean {
  return kind === 'confirmed' || kind === 'moved' || kind === 'undone' || kind === 'paid' || kind === 'paidUndone'
}
