/**
 * How the app looks for one person: light, dark or high contrast, and the text
 * size. Chosen in settings and applied to the whole page as data attributes that
 * `assets/main.css` reads.
 */

export const appearances = ['auto', 'light', 'dark', 'contrast'] as const
/** "auto" follows the phone's own light or dark setting. */
export type Appearance = (typeof appearances)[number]
export type Theme = Exclude<Appearance, 'auto'>

export const textSizes = ['standard', 'large', 'largest'] as const
export type TextSize = (typeof textSizes)[number]

export function resolveTheme(choice: Appearance, phoneIsDark: boolean): Theme {
  if (choice !== 'auto') return choice
  return phoneIsDark ? 'dark' : 'light'
}

export function applyAppearance(theme: Theme, textSize: TextSize): void {
  const root = document.documentElement
  root.dataset.theme = theme
  root.dataset.textSize = textSize
}
