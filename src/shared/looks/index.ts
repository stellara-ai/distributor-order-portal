import { type Appearance, appearances, type Look, readTokens, resolved } from './tokens'

/**
 * Every look in `src/shared/looks/<look>/<appearance>.tokens.json`, read once. The stylesheet gets them from
 * the build (`virtual:looks.css`, see `vite.config.ts`); the brand reads them here, to tint the greys
 * of the look a business uses.
 */
const files = import.meta.glob<Record<string, unknown>>('./*/*.tokens.json', { eager: true, import: 'default' })

export const looks: Record<string, Look> = {}
for (const [path, file] of Object.entries(files)) {
  const [, look, appearance] = /^\.\/([^/]+)\/([^/.]+)\.tokens\.json$/.exec(path) ?? []
  if (!look || !appearances.includes(appearance as Appearance)) continue
  looks[look] = { ...looks[look], [appearance as Appearance]: readTokens(file as never, path, look) }
}

/** The colors of a look in an appearance, by role (`well`, `ink`), as the screen shows them. */
export function lookColors(look: string, appearance: Appearance): Record<string, string> {
  const tokens = resolved(looks[look] ?? looks.base ?? {}, appearance)
  return Object.fromEntries(Object.entries(tokens).flatMap(([key, css]) => (key.startsWith('color.') ? [[key.slice(6), css]] : [])))
}
