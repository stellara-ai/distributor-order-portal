import { describe, expect, it } from 'vitest'

import { launchPath } from '../launches'

const origin = 'https://portal.example.com'

describe('a link clicked while the app is open', () => {
  it('opens its page in the app, query and all', () => {
    expect(launchPath('https://portal.example.com/order/history?order=1047', origin, '/order')).toBe('/order/history?order=1047')
  })

  it('does nothing for the page already open, another address, or none', () => {
    expect(launchPath('https://portal.example.com/drive', origin, '/drive')).toBeUndefined()
    expect(launchPath('https://evil.example.com/drive', origin, '/')).toBeUndefined()
    expect(launchPath(undefined, origin, '/')).toBeUndefined()
    expect(launchPath('not a link', origin, '/')).toBeUndefined()
  })
})
