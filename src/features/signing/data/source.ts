import { inject, type InjectionKey } from 'vue'

import type { DeliveryRecord, SignableInvoice, SigningRole } from '../model'

export interface SigningSource {
  readonly key: string
  /** Null when the order has no issued invoice the person can read. */
  getInvoice(reference: string, role: SigningRole): Promise<SignableInvoice | null>
  /** Safe to repeat with the same key. Throws a `SigningError`. */
  record(delivery: DeliveryRecord): Promise<void>
  /** Adds a forgotten photo of the signed paper. Safe to repeat with the same key. Throws a `SigningError`. */
  addPhoto(photo: { reference: string; locationId: string; submitKey: string; photo: string }): Promise<void>
}

export const signingSourceKey: InjectionKey<SigningSource> = Symbol('signing-source')

export function useSigningSource(): SigningSource {
  const source = inject(signingSourceKey)
  if (!source) throw new Error('No signing source was provided above this screen.')
  return source
}
