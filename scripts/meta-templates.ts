/**
 * Creates the product's WhatsApp templates in one business's WhatsApp account, from the one set of
 * drafts, and reads back what Meta decided. Meta keeps templates per account, so each business gets
 * its own copies of the same wording.
 *
 *   node --experimental-transform-types scripts/meta-templates.ts check
 *       reads the drafts and checks each against Meta's rules; nothing is sent
 *   node --experimental-transform-types scripts/meta-templates.ts status --business lamo
 *       lists the templates Meta holds for that business, with their state and any reason for a refusal
 *   node --experimental-transform-types scripts/meta-templates.ts submit batch1 --business lamo --host portal.lamodistributor.com [--yes]
 *       sends the chosen drafts (names, batch1, batch2 or all), English and Spanish, with buttons to
 *       that address; without --yes it only says what it would send. One already in that account,
 *       in that language, is skipped, so it is safe to run again. Sending needs the owner's approval.
 *   node --experimental-transform-types scripts/meta-templates.ts edit <names> --business lamo --host portal.lamodistributor.com [--yes]
 *       replaces the wording of templates already in that account with the drafts' (Meta reviews
 *       each again). Only approved, rejected or paused ones can be edited; one in review is left and
 *       said so. Meta allows one edit of an approved template a day, ten in 30 days. Never edit one
 *       the app sends while the blanks change: give the new wording a new name instead.
 *
 * Reads from the macOS Keychain, never from a file or the command line:
 *   meta-waba-<business>    the business's WhatsApp account ID
 *   meta-token-<business>   a stopgap token made in the business's own portfolio, if there is one;
 *   meta-token-stellara     else Stellara's own app's token (once Meta grants it advanced access)
 * Store each once: security add-generic-password -a "$USER" -s <service> -w
 * The token is never printed or written anywhere.
 */

import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { linkBaseOf, pick, problemsOf, readDrafts, requestOf, type DraftLanguage } from './metaTemplateDrafts.ts'

const GRAPH = 'https://graph.facebook.com/v25.0'
const DRAFTS = new URL('../docs/votel/whatsapp-template-drafts.md', import.meta.url)
const LANGUAGES: DraftLanguage[] = ['en', 'es']
/** The states in which Meta lets a template's wording be replaced. */
const EDITABLE = new Set(['APPROVED', 'REJECTED', 'PAUSED'])

interface MetaTemplate {
  id: string
  name: string
  language: string
  status: string
  category: string
  rejected_reason?: string
}

function keychain(service: string): string | undefined {
  const found = spawnSync('security', ['find-generic-password', '-a', process.env.USER ?? '', '-s', service, '-w'], { encoding: 'utf8' })
  return (found.status === 0 && found.stdout.trim()) || undefined
}

function required(service: string): string {
  const value = keychain(service)
  if (!value) throw new Error(`Nothing in the Keychain under ${service}. Store it: security add-generic-password -a "$USER" -s ${service} -w`)
  return value
}

function flag(args: string[], name: string): string | undefined {
  const at = args.indexOf(`--${name}`)
  return at >= 0 ? args[at + 1] : undefined
}

async function graph<T>(token: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path.startsWith('https://') ? path : `${GRAPH}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const json = (await response.json()) as T & { error?: { message?: string; error_user_msg?: string; code?: number } }
  if (!response.ok || json.error) {
    const e = json.error
    throw new Error(`Meta refused (${response.status}${e?.code ? `, code ${e.code}` : ''}): ${e?.error_user_msg ?? e?.message ?? 'no reason given'}`)
  }
  return json
}

async function metaTemplates(token: string, waba: string): Promise<MetaTemplate[]> {
  const all: MetaTemplate[] = []
  let next: string | undefined = `${waba}/message_templates?fields=id,name,language,status,category,rejected_reason&limit=100`
  while (next) {
    const page: { data: MetaTemplate[]; paging?: { next?: string } } = await graph(token, next)
    all.push(...page.data)
    next = page.paging?.next
  }
  return all
}

async function main(): Promise<void> {
  const [command = 'check', ...rest] = process.argv.slice(2)
  const yes = rest.includes('--yes')
  const business = flag(rest, 'business')
  const host = flag(rest, 'host')
  const words = rest.filter((w, i) => !w.startsWith('--') && !['--business', '--host'].includes(rest[i - 1] ?? ''))
  const drafts = readDrafts(readFileSync(DRAFTS, 'utf8'))
  const problems = drafts.templates.flatMap(problemsOf)

  if (command === 'check') {
    for (const t of drafts.templates) console.log(`${String(t.number).padStart(2)}. ${t.name}  blanks: ${t.blanks.join(', ')}  button: ${t.button.en} / ${t.button.es}`)
    if (problems.length) throw new Error(`Not ready:\n  ${problems.join('\n  ')}`)
    console.log(`\n${drafts.templates.length} drafts, ${drafts.templates.length * LANGUAGES.length} entries per business, all within Meta's rules.`)
    return
  }

  if (!business || !/^[a-z0-9-]+$/.test(business)) throw new Error('Say which business: --business <key>, e.g. --business lamo.')
  const waba = required(`meta-waba-${business}`)
  const token = keychain(`meta-token-${business}`) ?? required('meta-token-stellara')
  if (!/^\d+$/.test(waba)) throw new Error('The WhatsApp Business Account ID in the Keychain is not a number.')
  const held = await metaTemplates(token, waba)

  if (command === 'status') {
    for (const t of held.sort((a, b) => a.name.localeCompare(b.name) || a.language.localeCompare(b.language))) {
      console.log(`${t.name.padEnd(28)} ${t.language.padEnd(6)} ${t.status.padEnd(10)} ${t.category}${t.rejected_reason && t.rejected_reason !== 'NONE' ? `  refused: ${t.rejected_reason}` : ''}`)
    }
    console.log(`\n${held.length} templates in Meta.`)
    return
  }

  if (command === 'submit') {
    if (words.length === 0) throw new Error('Say which: names, batch1, batch2, approved or all.')
    if (!host) throw new Error("Say the business's app address: --host portal.example.com.")
    const linkBase = linkBaseOf(host)
    if (problems.length) throw new Error(`Not ready:\n  ${problems.join('\n  ')}`)
    const chosen = pick(drafts.templates, words)
    const has = new Set(held.map((t) => `${t.name}/${t.language}`))
    let sent = 0
    for (const draft of chosen) {
      for (const language of LANGUAGES) {
        if (has.has(`${draft.name}/${language}`)) { console.log(`skip  ${draft.name} ${language}: already in ${business}'s account`); continue }
        if (!yes) { console.log(`would send  ${draft.name} ${language} to ${business}, button ${linkBase}{{1}}`); continue }
        const made: { id: string; status: string; category: string } = await graph(token, `${waba}/message_templates`, requestOf(draft, language, linkBase))
        sent++
        console.log(`sent  ${draft.name} ${language}: ${made.status}, ${made.category}${made.category !== 'UTILITY' ? '  (Meta moved it out of Utility)' : ''}`)
      }
    }
    console.log(yes ? `\n${sent} sent. Run status later for Meta's decisions.` : '\nNothing sent: add --yes to send.')
    return
  }

  if (command === 'edit') {
    if (words.length === 0) throw new Error('Say which: names, batch1, batch2, approved or all.')
    if (!host) throw new Error("Say the business's app address: --host portal.example.com.")
    const linkBase = linkBaseOf(host)
    if (problems.length) throw new Error(`Not ready:\n  ${problems.join('\n  ')}`)
    const byKey = new Map(held.map((t) => [`${t.name}/${t.language}`, t]))
    let edited = 0
    for (const draft of pick(drafts.templates, words)) {
      for (const language of LANGUAGES) {
        const there = byKey.get(`${draft.name}/${language}`)
        if (!there) { console.log(`skip  ${draft.name} ${language}: not in ${business}'s account; submit it instead`); continue }
        if (!EDITABLE.has(there.status)) { console.log(`wait  ${draft.name} ${language}: ${there.status}; Meta edits it only once decided`); continue }
        if (!yes) { console.log(`would edit  ${draft.name} ${language} (${there.status})`); continue }
        const { components } = requestOf(draft, language, linkBase)
        await graph(token, there.id, { components })
        edited++
        console.log(`edited  ${draft.name} ${language}: back in Meta's review`)
      }
    }
    console.log(yes ? `\n${edited} edited. Run status later for Meta's decisions.` : '\nNothing edited: add --yes to edit.')
    return
  }

  throw new Error(`Unknown command ${command}: check, status, submit or edit.`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
