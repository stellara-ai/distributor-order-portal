import { computed, reactive, ref } from 'vue'

import { looksLikeEmail } from '@core/orderInput'
import { isMarkComplete, type LineMark, lineProblems, type Outcome } from '@core/signing'

import { randomId } from '@/shared/deviceStorage'
import { invoiceLinkState } from '@/shared/invoiceLink'
import { isNotAllowed } from '@/shared/notAllowed'
import { useInvoiceLinkQuery, useRecordDelivery, useSignableInvoiceQuery } from '../../data/queries'
import { type DeliveryRecord, SigningError, type SigningProblem, type SigningRole } from '../../model'

/** `ask`: did everything arrive. `check`: the items. `sign`: who, and the signature. `paper`: the office marks it delivered. */
export type SigningStep = 'ask' | 'check' | 'sign' | 'paper' | 'done'

/** Where the person is in signing one invoice, and everything said so far. Nothing is lost by a failed save. */
export function useSigning(reference: string, role: SigningRole, mark: boolean) {
  const query = useSignableInvoiceQuery(reference, role)
  const save = useRecordDelivery()
  const invoice = computed(() => query.data.value ?? undefined)
  const file = computed(() => invoice.value?.file)
  const link = useInvoiceLinkQuery(computed(() => (typeof file.value === 'object' ? file.value.path : undefined)))
  const invoiceLink = computed(() => invoiceLinkState(file.value, link.data.value, link.isError.value))
  const lines = computed(() => invoice.value?.lines ?? [])

  const step = ref<SigningStep>(mark ? 'paper' : 'ask')
  const outcome = ref<Outcome>('all_received')
  const arrived = reactive(new Set<string>())
  const marks = ref<Record<string, LineMark>>({})
  const allTicked = ref(false)
  const contactId = ref<string>()
  const name = ref('')
  /** A new name's email, so they are told it was signed in their name. */
  const email = ref('')
  /** What arrived goes under the signature the client already gave. */
  const underEarly = ref(false)
  const photo = ref<string>()
  const problem = ref<SigningProblem>()
  const submitKey = randomId()

  const checkReady = computed(() => lines.value.every((line) => arrived.has(line.id) || isMarkComplete(line, marks.value[line.id])))
  /** On the client's own device, the person signed in unless they choose another; on the business's, a name typed. */
  const self = computed(() => invoice.value?.self ?? name.value.trim())
  const signerReady = computed(() => underEarly.value || contactId.value !== undefined || (self.value.length >= 2 && looksLikeEmail(email.value)))
  const signerName = computed(() => (underEarly.value && invoice.value?.early?.signerName) || (invoice.value?.signers.find(({ id }) => id === contactId.value)?.name ?? self.value))

  function answer(wanted: 'all_received' | 'not_checked' | 'signed_early') {
    outcome.value = wanted
    step.value = 'sign'
  }

  function tick(id: string, came: boolean) {
    if (came) arrived.add(id)
    else arrived.delete(id)
  }

  function tickAll() {
    for (const { id } of lines.value) arrived.add(id)
    allTicked.value = true
  }

  function checked() {
    outcome.value = lines.value.every(({ id }) => arrived.has(id)) ? 'all_received' : 'exceptions'
    step.value = 'sign'
  }

  function back() {
    const checking = arrived.size > 0 || Object.keys(marks.value).length > 0
    problem.value = undefined
    step.value = step.value === 'sign' && checking && outcome.value !== 'not_checked' ? 'check' : 'ask'
  }

  async function record(signature?: string): Promise<void> {
    const signing = invoice.value
    if (!signing || save.isPending.value) return
    const marking = step.value === 'paper'
    // Marked by the office under the client's earlier signature: it arrived, and nobody said what was checked.
    const useEarly = marking ? signing.early !== undefined : underEarly.value
    const said: Outcome = marking && useEarly ? 'not_checked' : marking ? 'signed_on_paper' : outcome.value
    const checking = arrived.size > 0 || Object.keys(marks.value).length > 0
    const mode: DeliveryRecord['checkMode'] = said === 'exceptions' || said === 'all_received' ? (!checking ? 'skipped' : allTicked.value ? 'select_all' : 'one_by_one') : undefined
    problem.value = undefined
    try {
      await save.mutateAsync({
        reference,
        locationId: signing.locationId,
        submitKey,
        outcome: said,
        ...(mode ? { checkMode: mode } : {}),
        ...(marking || useEarly ? {} : { signer: contactId.value ? { contactId: contactId.value } : { name: self.value, ...(!invoice.value?.self && email.value.trim() ? { email: email.value.trim() } : {}) } }),
        ...(marking || useEarly || !signature ? {} : { signature }),
        ...(marking && !useEarly && photo.value ? { photo: photo.value } : {}),
        useEarly,
        signedAt: new Date().toISOString(),
        items: said === 'exceptions' ? lineProblems(lines.value, arrived, marks.value) : [],
      })
      step.value = 'done'
    } catch (error) {
      problem.value = error instanceof SigningError ? error.problem : isNotAllowed(error) ? 'notAllowed' : 'failed'
    }
  }

  return { query, invoice, invoiceLink, readInvoice: () => void link.refetch(), lines, step, outcome, arrived, marks, contactId, name, email, underEarly, photo, problem, checkReady, signerReady, signerName, saving: save.isPending, answer, tick, tickAll, checked, back, record }
}
