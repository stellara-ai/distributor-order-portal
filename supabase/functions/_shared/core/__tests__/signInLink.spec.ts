import { describe, expect, it } from 'vitest'

import { SIGN_IN_LINK_PATH, signInLink, tokenHashOf } from '../signInLink.ts'

const hash = 'a'.repeat(56)

describe('a sign-in link', () => {
  it("opens the app's sign-in page at the business's address, the token after #", () => {
    expect(signInLink('portal.example.com', hash)).toBe(`https://portal.example.com${SIGN_IN_LINK_PATH}#${hash}`)
  })

  it('is not made from a token that could change the link', () => {
    expect(signInLink('portal.example.com', 'abc/../x')).toBeUndefined()
    expect(signInLink('portal.example.com', '')).toBeUndefined()
  })

  it('reads the token back from the address after #, with or without the #', () => {
    expect(tokenHashOf(`#${hash}`)).toBe(hash)
    expect(tokenHashOf(hash)).toBe(hash)
    expect(tokenHashOf('#')).toBeUndefined()
    expect(tokenHashOf('#<script>')).toBeUndefined()
  })
})
