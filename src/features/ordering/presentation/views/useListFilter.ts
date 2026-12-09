import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const one = (value: unknown): string => (typeof value === 'string' ? value : '')

/**
 * What a product list is narrowed to, kept in the address so a reload, Back or a shared link keeps it:
 * the words searched (`q`) and one category (`cat`). Both are held here as they change and written to
 * the address together, so a fast typist never loses a letter to a navigation still under way, and
 * the address coming back from a write of ours never moves the field.
 */
export function useListFilter() {
  const route = useRoute()
  const router = useRouter()

  const query = ref(one(route.query.q))
  const category = ref<string | undefined>(one(route.query.cat) || undefined)
  let writing = 0

  watch([query, category], async ([words, chosen]) => {
    const q = words.trim() === '' ? undefined : words
    if (one(route.query.q) === (q ?? '') && one(route.query.cat) === (chosen ?? '')) return
    writing += 1
    try {
      await router.replace({ query: { ...route.query, q, cat: chosen } })
    } finally {
      writing -= 1
    }
  })

  // Back and Forward change the address under the screen: the list follows it.
  watch(
    () => [route.query.q, route.query.cat] as const,
    ([q, cat]) => {
      if (writing > 0) return
      if (one(q) !== query.value && !(one(q) === '' && query.value.trim() === '')) query.value = one(q)
      if ((one(cat) || undefined) !== category.value) category.value = one(cat) || undefined
    },
  )

  return { query, category }
}
