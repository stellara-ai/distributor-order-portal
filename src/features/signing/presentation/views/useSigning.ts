import { computed, reactive, ref } from 'vue'

import { isMarkComplete, type LineMark, lineProblems, type Outcome } from '@core/signing'

import { randomId } from '@/shared/deviceStorage'
import { useRecordDelivery, useSignableInvoiceQuery } from '../../data/queries'
import { type DeliveryRecord, SigningError, type SigningProblem, type SigningRole } from '../../model'

/** `ask`: did everything arrive. `check`: the items. `sign`: who, and the signature. `paper`: on paper. */
export type SigningStep = 'ask' | 'check' | 'sign' | 'paper' | 'done'

/** Where the person is in signing one invoice, and everything said so far. Nothing is lost by a failed save. */
export function useSigning(reference: string, role: SigningRole) {
  const query = useSignableInvoiceQuery(reference, role)
  const save = useRecordDelivery()
  const invoice = computed(() => query.data.value ?? undefined)
  const lines = computed(() => invoice.value?.lines ?? [])

  const step = ref<SigningStep>('ask')
  const outcome = ref<Outcome>('all_received')
  const arrived = reactive(new Set<string>())
  const marks = ref<Record<string, LineMark>>({})
  const allTicked = ref(false)
  const contactId = ref<string>()
  const name = ref('')
  const useEarly = ref(false)
  const photo = ref<string>()
  const problem = ref<SigningProblem>()
  const submitKey = randomId()

  const checkReady = computed(() => lines.value.every((line) => arrived.has(line.id) || isMarkComplete(line, marks.value[line.id])))
  /** Typed on the business's device; on the client's own, the person signed in. */
  const named = computed(() => invoice.value?.self ?? name.value.trim())
  const signerReady = computed(() => useEarly.value || contactId.value !== undefined || named.value.length >= 2)
  const signerName = computed(() => {
    if (useEarly.value) return invoice.value?.early?.signerName ?? ''
    return invoice.value?.signers.find(({ id }) => id === contactId.value)?.name ?? named.value
  })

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
    const paper = step.value === 'paper'
    const said: Outcome = paper ? 'signed_on_paper' : outcome.value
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
        ...(paper || useEarly.value ? {} : { signer: contactId.value ? { contactId: contactId.value } : { name: named.value } }),
        ...(paper || useEarly.value || !signature ? {} : { signature }),
        ...(paper && photo.value ? { photo: photo.value } : {}),
        useEarly: !paper && useEarly.value,
        signedAt: new Date().toISOString(),
        items: said === 'exceptions' ? lineProblems(lines.value, arrived, marks.value) : [],
      })
      step.value = 'done'
    } catch (error) {
      problem.value = error instanceof SigningError ? error.problem : 'failed'
    }
  }

  return { query, invoice, lines, step, outcome, arrived, marks, contactId, name, useEarly, photo, problem, checkReady, signerReady, signerName, saving: save.isPending, answer, tick, tickAll, checked, back, record }
}
