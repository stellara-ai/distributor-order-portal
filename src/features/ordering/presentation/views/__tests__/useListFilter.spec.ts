// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useListFilter } from '../useListFilter'

enableAutoUnmount(afterEach)

async function setUp(start: string) {
  let filter: ReturnType<typeof useListFilter> | undefined
  const List = defineComponent(() => {
    filter = useListFilter()
    return () => h('div')
  })
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/order', component: List }] })
  await router.push(start)
  mount(defineComponent(() => () => h('div', [h(List)])), { global: { plugins: [router] } })
  await flushPromises()
  return { router, filter: filter as ReturnType<typeof useListFilter> }
}

describe('a list filter kept in the address', () => {
  it('starts from the address', async () => {
    const { filter } = await setUp('/order?q=lettuce&cat=produce')
    expect(filter.query.value).toBe('lettuce')
    expect(filter.category.value).toBe('produce')
  })

  it('writes what is typed and chosen, and drops what is cleared', async () => {
    const { router, filter } = await setUp('/order?favorite=1')
    filter.query.value = 'milk'
    filter.category.value = 'dairy'
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ favorite: '1', q: 'milk', cat: 'dairy' })
    filter.query.value = '  '
    filter.category.value = undefined
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ favorite: '1' })
  })

  it('follows the address when it changes under the screen', async () => {
    const { router, filter } = await setUp('/order')
    await router.push('/order?q=eggs')
    await nextTick()
    expect(filter.query.value).toBe('eggs')
  })
})

describe('typing fast', () => {
  it('keeps every letter while earlier writes are still landing', async () => {
    const { router, filter } = await setUp('/order')
    for (const typed of ['l', 'le', 'let', 'lett']) {
      filter.query.value = typed
      await nextTick()
    }
    await flushPromises()
    expect(filter.query.value).toBe('lett')
    expect(router.currentRoute.value.query).toEqual({ q: 'lett' })
  })
})
