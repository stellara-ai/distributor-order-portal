import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { linkBaseOf, pick, problemsOf, readDrafts, requestOf } from '../metaTemplateDrafts.ts'

const drafts = readDrafts(readFileSync(new URL('../../docs/votel/whatsapp-template-drafts.md', import.meta.url), 'utf8'))

describe('the WhatsApp template drafts', () => {
  it('reads all 40, numbered in order, and names no business', () => {
    expect(drafts.templates.map((t) => t.number)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1))
    expect(JSON.stringify(drafts)).not.toMatch(/lamo/i)
  })

  it("all meet Meta's rules", () => {
    expect(drafts.templates.flatMap(problemsOf)).toEqual([])
  })

  it('builds the request Meta takes: real line breaks, one sample per blank, the button blank at the end', () => {
    const confirmed = drafts.templates.find((t) => t.name === 'order_confirmed_no_invoice')!
    const request = requestOf(confirmed, 'es', linkBaseOf('portal.example.com'))
    const [body, buttons] = request.components
    expect(request).toMatchObject({ name: 'order_confirmed_no_invoice', language: 'es', category: 'UTILITY' })
    expect(body).toMatchObject({ type: 'BODY', example: { body_text: [['viernes 12 de diciembre', 'Cocina Central', '1057', 'Sunrise Foods']] } })
    expect((body as { text: string }).text).toBe('*Pedido para el {{1}} - {{2}}*\nConfirmado: pedido {{3}} de {{4}}.\n\nToque Ver el pedido abajo para abrirlo en la app.')
    expect(buttons).toEqual({
      type: 'BUTTONS',
      buttons: [{ type: 'URL', text: 'Ver el pedido', url: 'https://portal.example.com/{{1}}', example: ['https://portal.example.com/order/history?order=1057'] }],
    })
  })

  it('finds two blanks side by side and a blank at the end', () => {
    const bad = { ...drafts.templates[0]!, body: { en: 'Order {{1}} {{2}} by {{3}} at {{4}}.', es: 'Pedido {{1}} de {{2}} por {{3}} en {{4}}' } }
    expect(problemsOf(bad)).toEqual(['order_confirmed_no_invoice (en): two blanks side by side', 'order_confirmed_no_invoice (es): ends with a blank'])
  })

  it("takes only a plain address as a business's button start", () => {
    expect(linkBaseOf('portal.lamodistributor.com')).toBe('https://portal.lamodistributor.com/')
    expect(() => linkBaseOf('https://portal.example.com/')).toThrow('is not an address like portal.example.com.')
  })

  it('picks by batch or name, and refuses a name it does not know', () => {
    expect(pick(drafts.templates, ['batch1'])).toHaveLength(18)
    expect(pick(drafts.templates, ['batch2'])).toHaveLength(12)
    expect(pick(drafts.templates, ['approved'])).toHaveLength(10)
    expect(pick(drafts.templates, ['delivery_late', 'all'])).toHaveLength(40)
    expect(() => pick(drafts.templates, ['order_confirm'])).toThrow('No draft is called order_confirm.')
  })
})
