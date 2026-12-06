/** A color as typed or picked, the way the settings keep it: `#` and lower case. The server refuses anything else. */
export function typedColor(value: string): string {
  const typed = value.trim().toLowerCase()
  return typed.startsWith('#') ? typed : `#${typed}`
}
