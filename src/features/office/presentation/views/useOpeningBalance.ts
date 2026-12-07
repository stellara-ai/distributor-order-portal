import { computed, ref, type Ref } from 'vue'

import { openingBalancePlan } from '@core/payments'

import { useOpeningPreviewQuery } from '../../data/queries'

/** The numbers in what was pasted: split at spaces, commas, semicolons and new lines. */
export function pastedNumbers(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((number) => number.trim()).filter(Boolean))]
}

/**
 * The opening balance before it is set (payments-spec.md, section 11): the invoices before the day
 * chosen, each ticked as already paid unless its number was pasted as still owed or it was unticked;
 * a tap undoes either. What it would settle is worked out by the same rule the server keeps.
 */
export function useOpeningBalance(today: Ref<string | undefined>) {
  const asOf = ref('')
  const pasted = ref('')
  /** Ticked by hand: unticked as pasted, ticked again. */
  const tickedBack = ref<string[]>([])
  /** Unticked by hand. */
  const unticked = ref<string[]>([])

  const day = computed(() => asOf.value || today.value || '')
  const future = computed(() => today.value !== undefined && day.value > today.value)
  const preview = useOpeningPreviewQuery(computed(() => (future.value ? '' : day.value)))
  const invoices = computed(() => preview.data.value?.invoices ?? [])
  const names = computed(() => pastedNumbers(pasted.value))

  const open = computed(() => [...new Set([...names.value.filter((number) => !tickedBack.value.includes(number)), ...unticked.value])])
  const plan = computed(() => openingBalancePlan(invoices.value, open.value))
  const settledCents = computed(() => plan.value.byClient.reduce((sum, client) => sum + client.amountCents, 0))

  /** Each client's invoices together, clients by name, with what one payment would settle. */
  const groups = computed(() => {
    const byClient = new Map<string, { clientId: string; clientName: string; invoices: typeof invoices.value }>()
    for (const invoice of invoices.value) {
      const group = byClient.get(invoice.clientId) ?? { clientId: invoice.clientId, clientName: invoice.clientName, invoices: [] }
      group.invoices.push(invoice)
      byClient.set(invoice.clientId, group)
    }
    return [...byClient.values()]
      .map((group) => ({ ...group, settlesCents: plan.value.byClient.find((client) => client.clientId === group.clientId)?.amountCents ?? 0 }))
      .sort((a, b) => a.clientName.localeCompare(b.clientName))
  })

  const isOpen = (number: string) => open.value.includes(number)
  function toggle(number: string) {
    const drop = (list: Ref<string[]>) => (list.value = list.value.filter((each) => each !== number))
    if (isOpen(number)) {
      if (unticked.value.includes(number)) drop(unticked)
      else tickedBack.value = [...tickedBack.value, number]
    } else if (tickedBack.value.includes(number)) drop(tickedBack)
    else unticked.value = [...unticked.value, number]
  }

  function setDay(value: string) {
    asOf.value = value
    tickedBack.value = []
    unticked.value = []
  }

  return { day, future, preview, groups, plan, settledCents, open, pasted, isOpen, toggle, setDay }
}
