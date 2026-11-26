/**
 * The name under the app's icon on a phone's home screen. Phones cut it at about twelve
 * characters, so a business may set a short one; until it does, the first word of its name.
 */

export const APP_NAME_MAX = 12

export function appShortName(businessName: string, appName?: string): string {
  const chosen = appName?.trim()
  if (chosen) return chosen.slice(0, APP_NAME_MAX)
  const [first = ''] = businessName.trim().split(/\s+/)
  return first.slice(0, APP_NAME_MAX)
}
