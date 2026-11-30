import { RefusedError } from '@core/orderInput'

/**
 * The server said this person may not do this: their role lacks the permission. Every screen says
 * so plainly (`common.notAllowed`), so they know to ask their office, never that something broke.
 */
export const isNotAllowed = (error: unknown): boolean => error instanceof RefusedError && error.refusal === 'not_allowed'
