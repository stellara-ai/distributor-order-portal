/**
 * What the notice after Confirm, or after a new delivery day, says: whether it worked, and for which orders. One
 * order reads "Main kitchen · Tomorrow"; several, from "Confirm all ready", "4 orders".
 */
export interface ConfirmedNotice {
  /** `changed`: refused, because the kitchen changed the order since the office saw it. `moved`: its delivery day was changed. `undoUnknown`: no answer came, so it may have been undone. `undoChanged`: the order changed meanwhile. */
  kind: 'confirmed' | 'failed' | 'changed' | 'moved' | 'undone' | 'undoFailed' | 'undoUnknown' | 'undoChanged' | 'undoExpired'
  references: string[]
  /** What the second line says, already in the person's language. */
  label: string
  /** Changes with every confirmation, so a second one restarts the notice's time. */
  id: number
}

/** A confirmation (one order or a batch) that can be taken back. */
export type Undoable = Pick<ConfirmedNotice, 'references' | 'label'>

/** It worked: nothing is left for the person to do, so the notice may go by itself. */
export function isSettled({ kind }: Pick<ConfirmedNotice, 'kind'>): boolean {
  return kind === 'confirmed' || kind === 'moved' || kind === 'undone'
}
