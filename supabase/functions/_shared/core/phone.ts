/**
 * Phone numbers, one way everywhere (owner, 2026-12-06): typed as (305) 469-1560, kept as an
 * international number (+13054691560), shown as (305) 469-1560. US numbers only for now, the +1
 * implied; kept international so other countries can come later without touching what is saved.
 * Pure, no I/O; the browser and the use cases share these rules.
 */
import * as z from 'zod'

/**
 * A US number as kept (+1 and ten digits), from what a person types: with or without +1, spaces,
 * dashes, dots or brackets. Undefined when it is not a US number.
 */
export function usPhone(typed: string): string | undefined {
  const digits = typed.replace(/[\s().-]/g, '')
  const match = /^(?:\+?1)?([2-9]\d{2}[2-9]\d{6})$/.exec(digits)
  return match ? `+1${match[1]}` : undefined
}

/** A US number as it is said, (305) 555-0142; any other number as it was stored. */
export function formatPhone(international: string): string {
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(international)
  return us ? `(${us[1]}) ${us[2]}-${us[3]}` : international
}

/** The digits of a US number being typed, ten at most. A leading 1 is the country's: no area code starts with 1. */
export function phoneDigits(typed: string): string {
  return typed.replace(/\D/g, '').replace(/^1/, '').slice(0, 10)
}

/** What is typed, shaped as it goes: (3, (305, (305) 4, (305) 469-1, (305) 469-1560. */
export function typingPhone(typed: string): string {
  const digits = phoneDigits(typed)
  if (digits.length === 0) return ''
  if (digits.length <= 3) return `(${digits}`
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}

/** A phone a person may leave empty: empty stays empty, anything else must be a US number and is kept as +1. */
export const optionalPhone = z
  .string()
  .trim()
  .max(40)
  .default('')
  .transform((typed, context) => {
    if (typed === '') return ''
    const phone = usPhone(typed)
    if (phone === undefined) {
      context.addIssue({ code: 'custom', message: 'not a US number' })
      return z.NEVER
    }
    return phone
  })

/** A phone that must be given, kept as +1. */
export const requiredPhone = z
  .string()
  .trim()
  .max(40)
  .transform((typed, context) => {
    const phone = usPhone(typed)
    if (phone === undefined) {
      context.addIssue({ code: 'custom', message: 'not a US number' })
      return z.NEVER
    }
    return phone
  })
