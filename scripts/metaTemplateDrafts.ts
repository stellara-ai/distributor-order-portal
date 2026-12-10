/**
 * Reads the WhatsApp template drafts (docs/votel/whatsapp-template-drafts.md) into the requests
 * Meta's template API takes, and checks each against Meta's rules first. Pure: no network, no files.
 * The drafts file stays the one source for every business: what the owner read is what is sent,
 * the business's name a blank and its address given when sending.
 */

export type DraftLanguage = 'en' | 'es'

export interface TemplateDraft {
  number: number
  name: string
  /** What each blank holds, in order, as the drafts name them ("order", "day", "business"). */
  blanks: string[]
  button: Record<DraftLanguage, string>
  body: Record<DraftLanguage, string>
}

export interface Drafts {
  templates: TemplateDraft[]
}

/** Made-up samples Meta's reviewers read, by what the blank holds. Never real customer data. */
const SAMPLES: Record<string, Record<DraftLanguage, string>> = {
  order: { en: '1057', es: '1057' },
  day: { en: 'Friday, Dec 12', es: 'viernes 12 de diciembre' },
  'delivery day': { en: 'Friday, Dec 12', es: 'viernes 12 de diciembre' },
  business: { en: 'Sunrise Foods', es: 'Sunrise Foods' },
  invoice: { en: '1203', es: '1203' },
  'old invoice': { en: '1202', es: '1202' },
  'new invoice': { en: '1203', es: '1203' },
  location: { en: 'Cocina Central', es: 'Cocina Central' },
  'whose device': { en: 'Luis Pérez', es: 'Luis Pérez' },
  signer: { en: 'Ana Ruiz', es: 'Ana Ruiz' },
  'who set it': { en: 'Ana Ruiz', es: 'Ana Ruiz' },
  favorite: { en: 'Weekday produce', es: 'Verduras de semana' },
  time: { en: '7:00 AM', es: '7:00 AM' },
  'previous day': { en: 'Thursday, Dec 11', es: 'jueves 11 de diciembre' },
  items: { en: '6 Case Roma tomatoes · 2 Sack Yellow onions', es: '6 Caja Tomates Roma · 2 Saco Cebollas amarillas' },
  changes: { en: 'Roma tomatoes: 6 → 8 · − Cilantro', es: 'Tomates Roma: 6 → 8 · − Cilantro' },
  'the reason': {
    en: 'Ordering for Friday, Dec 12 had already closed.',
    es: 'El pedido para el viernes 12 de diciembre ya había cerrado.',
  },
}

/** The page each button's sample opens. */
const ORDER_PAGE = 'order/history?order=1057'
const ORDERING_PAGE = 'order'
const LOAD_PAGE = 'drive?day=2026-12-12'
const ORDER_BUTTONS = new Set(['See the order', 'See the invoice'])

export function readDrafts(markdown: string): Drafts {
  const heads = [...markdown.matchAll(/^\*\*(\d+)\. `([a-z0-9_]+)`\*\*.*$/gm)]
  const templates = heads.map((head, i) => {
    const end = heads[i + 1]?.index ?? markdown.length
    return readOne(Number(head[1]), head[2]!, markdown.slice(head.index, end))
  })
  if (templates.length === 0) throw new Error('No templates found in the drafts.')
  return { templates }
}

function readOne(number: number, name: string, text: string): TemplateDraft {
  const where = `#${number} ${name}`
  const blanksLine = /^Blanks: (.*?)\. Button: (.+?) \/ (.+?)\.\s*$/m.exec(text)
  if (!blanksLine) throw new Error(`${where}: no "Blanks: … Button: … / …." line.`)
  const blanks = blanksLine[1]!
    .split(', ')
    .filter((part) => /^\d+ /.test(part))
    .map((part, i) => {
      const [n, ...rest] = part.split(' ')
      if (Number(n) !== i + 1) throw new Error(`${where}: blank ${n} is out of order.`)
      return rest.join(' ').split('`')[0]!.trim()
    })
  const body = (language: string): string => {
    const line = new RegExp(`^- ${language.toUpperCase()}: (.+)$`, 'm').exec(text)
    if (!line) throw new Error(`${where}: no ${language.toUpperCase()} body.`)
    return line[1]!.replaceAll('\\n', '\n')
  }
  return {
    number,
    name,
    blanks,
    button: { en: blanksLine[2]!, es: blanksLine[3]! },
    body: { en: body('en'), es: body('es') },
  }
}

/** Meta's rules a draft must meet before it is sent; empty when it meets them all. */
export function problemsOf(draft: TemplateDraft): string[] {
  const problems: string[] = []
  for (const language of ['en', 'es'] as const) {
    const body = draft.body[language]
    const used = [...body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]))
    const say = (problem: string) => problems.push(`${draft.name} (${language}): ${problem}`)
    if (used.join() !== draft.blanks.map((_, i) => i + 1).join()) say(`blanks ${used.join(', ')} do not run 1 to ${draft.blanks.length} once each`)
    if (/^\s*\{\{/.test(body)) say('starts with a blank')
    if (/\}\}\s*$/.test(body)) say('ends with a blank')
    if (/\}\}\s*\{\{/.test(body)) say('two blanks side by side')
    if (body.length > 1024) say('body over 1024 characters')
    if (draft.button[language].length > 25) say('button label over 25 characters')
    for (const blank of draft.blanks) if (!SAMPLES[blank]) say(`no sample for the blank "${blank}"`)
  }
  if (!/^[a-z0-9_]{1,512}$/.test(draft.name)) problems.push(`${draft.name}: the name may hold only a–z, 0–9 and _`)
  return problems
}

/** A business's app address as the button's start: "portal.example.com" → "https://portal.example.com/". */
export function linkBaseOf(host: string): string {
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) throw new Error(`${host} is not an address like portal.example.com.`)
  return `https://${host}/`
}

/** The body of POST /{WABA id}/message_templates for one language of one draft, for one business's address. */
export function requestOf(draft: TemplateDraft, language: DraftLanguage, linkBase: string) {
  const page = ORDER_BUTTONS.has(draft.button.en) ? ORDER_PAGE : draft.button.en === 'See the load' ? LOAD_PAGE : ORDERING_PAGE
  return {
    name: draft.name,
    language,
    category: 'UTILITY',
    components: [
      {
        type: 'BODY',
        text: draft.body[language],
        example: { body_text: [draft.blanks.map((blank) => SAMPLES[blank]![language])] },
      },
      {
        type: 'BUTTONS',
        buttons: [{ type: 'URL', text: draft.button[language], url: `${linkBase}{{1}}`, example: [`${linkBase}${page}`] }],
      },
    ],
  }
}

/** Which drafts a word picks: a name, "batch1" (1–18), "batch2" (19–30), "approved" (31 on, approved before the drafts) or "all". */
export function pick(templates: TemplateDraft[], words: string[]): TemplateDraft[] {
  const chosen = new Set<TemplateDraft>()
  for (const word of words) {
    const matches =
      word === 'all' ? templates
      : word === 'batch1' ? templates.filter((t) => t.number <= 18)
      : word === 'batch2' ? templates.filter((t) => t.number >= 19 && t.number <= 30)
      : word === 'approved' ? templates.filter((t) => t.number >= 31)
      : templates.filter((t) => t.name === word)
    if (matches.length === 0) throw new Error(`No draft is called ${word}.`)
    for (const t of matches) chosen.add(t)
  }
  return [...chosen]
}
