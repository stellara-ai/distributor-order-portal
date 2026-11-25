/** The person signed in, as the bar shows them. */
export interface Person {
  name: string
  email: string
}

/** The first letters of the first and last words of the name; of the email where there is no name. */
export function initials({ name, email }: Person): string {
  const words = (name.trim() || email).split(/\s+/).filter(Boolean)
  const ends = words.length > 1 ? [words[0], words.at(-1)] : words
  return ends.map((word) => [...(word ?? '')][0] ?? '').join('').toLocaleUpperCase()
}

/** White reads on every one of these at 4.5 to 1 or better. */
export const personColors = ['#9a3412', '#854d0e', '#3f6212', '#166534', '#115e59', '#155e75', '#1e40af', '#5b21b6', '#86198f', '#9d174d'] as const

/** Always the same colour for the same person, on every device. */
export function personColor({ email }: Person): string {
  let sum = 0
  for (const character of email.toLowerCase()) sum = (sum * 31 + (character.codePointAt(0) ?? 0)) % 1_000_003
  return personColors[sum % personColors.length] ?? personColors[0]
}
