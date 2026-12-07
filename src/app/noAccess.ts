import { shallowRef } from 'vue'

import { type AppPart, opens, type Permission } from '@core/permissions'

/** What a screen asks of a person's role, level by level: the parts it opens in (any one), and the permission it needs. */
export interface ScreenAsks {
  opens?: readonly AppPart[]
  needs?: Permission
}

/**
 * The permissions a person lacks to open a screen: any one of them would open it. None when they may.
 * A part asks any of its permissions (`opens`); a screen's own need is that one permission.
 */
export function missingFor(levels: readonly ScreenAsks[], held: readonly Permission[], mayOpenPart: (part: AppPart) => boolean): Permission[] | undefined {
  for (const { opens: parts } of levels) {
    if (parts && !parts.some(mayOpenPart)) return [...new Set(parts.flatMap((part) => opens[part]))]
  }
  for (const { needs } of levels) {
    if (needs && !held.includes(needs)) return [needs]
  }
  return undefined
}

/** What the last screen refused lacked, for the screen that says so. */
export const refused = shallowRef<readonly Permission[]>([])
