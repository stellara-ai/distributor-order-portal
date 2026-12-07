/** Marking what an order needed looked at handled, as the screens show it: how the last try went. */
export interface LookHandling {
  /** The order being marked right now. */
  saving: string | undefined
  /** The order that could not be marked. */
  failed: string | undefined
  /** It could not be marked because the person may not change orders. */
  notAllowed: boolean
  /** No connection. */
  disabled: boolean
  /** The person may change orders; anyone else still sees that it needs a look. */
  allowed: boolean
}
