import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import { orderingScreens } from '../routes'

function router() {
  return createRouter({ history: createMemoryHistory(), routes: [{ path: '/order', children: orderingScreens }] })
}

describe('the ordering screens', () => {
  it('opens on Products, with Favorites beside it as a tab', () => {
    const routes = router()
    expect(routes.resolve('/order').name).toBe('order-usual')
    expect(routes.resolve('/order/favorites').meta).toMatchObject({ tabs: 'order', depth: 0 })
  })

  it('leads the old catalog address to Products, keeping its search and category', async () => {
    const routes = router()
    await routes.push('/order/catalog?q=lime&category=produce')
    expect(routes.currentRoute.value.name).toBe('order-usual')
    expect(routes.currentRoute.value.query).toEqual({ q: 'lime', category: 'produce' })
  })
})
