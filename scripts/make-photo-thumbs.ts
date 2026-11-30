/**
 * Gives every product photo from before the two sizes its small copy for lists: 128 by 128, from
 * the photo already kept, saved beside it and recorded as the product's `thumb_path`. Photos
 * uploaded in the app get both sizes as they are saved, so this is needed once per business that
 * was imported. Uses macOS's `sips`, which reads WebP but writes only JPEG; at this size a JPEG is
 * about as small. Holds no data.
 *
 *   node --experimental-transform-types scripts/make-photo-thumbs.ts --check    says how many
 *   node --experimental-transform-types scripts/make-photo-thumbs.ts --apply    makes them; safe to run again
 */

import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const apply = process.argv.includes('--apply')
if (!apply && !process.argv.includes('--check')) throw new Error('Say --check or --apply.')

function supabase(...args: string[]): string {
  const { status, stdout, stderr } = spawnSync('npx', ['--yes', 'supabase', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (status !== 0) throw new Error(`supabase ${args[0]} ${args[1]} failed: ${(stdout + stderr).slice(-1500)}`)
  return stdout
}

function query(sql: string): { id: string; photo_path: string }[] {
  const answer = supabase('db', 'query', '--remote', '--yes', sql)
  const body = JSON.parse(answer.slice(answer.indexOf('{'))) as { rows: { id: string; photo_path: string }[] }
  return body.rows
}

const waiting = query('select id, photo_path from public.products where photo_path is not null and thumb_path is null order by id')
console.log(`${waiting.length} photos without a small copy`)
if (!apply || waiting.length === 0) process.exit(0)

const work = mkdtempSync(join(tmpdir(), 'thumbs-'))
try {
  const large = join(work, 'large')
  const small = join(work, 'small')
  const made: { id: string; path: string }[] = []
  for (const { id, photo_path: path } of waiting) {
    const from = join(large, path)
    mkdirSync(dirname(from), { recursive: true })
    supabase('storage', 'cp', '--experimental', '--remote', '--yes', `ss:///product-photos/${path}`, from)
    // Beside the photo, under the business's folder: <business>/<product>/thumb-<photo>.jpg
    const thumb = `${path.split('/')[0]}/${id}/thumb-${path.split('/').pop()?.replace(/\.\w+$/, '')}.jpg`
    const to = join(small, thumb)
    mkdirSync(dirname(to), { recursive: true })
    const resized = spawnSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-z', '128', '128', from, '--out', to], { encoding: 'utf8' })
    if (resized.status !== 0 || statSync(to).size === 0) throw new Error(`Resizing ${path} failed: ${resized.stderr}`)
    made.push({ id, path: thumb })
  }
  for (const business of readdirSync(small)) supabase('storage', 'cp', '--experimental', '--remote', '--yes', '-r', '-j', '4', join(small, business), 'ss:///product-photos/')
  const values = made.map(({ id, path }) => `('${id}'::uuid, '${path.replaceAll("'", "''")}')`).join(',\n  ')
  const sql = join(work, 'thumbs.sql')
  // Only products still without one, so a second run changes nothing.
  writeFileSync(sql, `begin;\nupdate public.products p set thumb_path = t.path from (values\n  ${values}\n) as t(id, path) where p.id = t.id and p.thumb_path is null;\ncommit;\n`, { mode: 0o600 })
  supabase('db', 'query', '--remote', '--yes', '-f', sql)
  console.log(`${made.length} small copies made and recorded`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
