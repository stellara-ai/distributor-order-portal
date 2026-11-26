import { readInstallDetails } from '@/shared/api/installDetails'

/**
 * Points the browser at this business's install details and gives iPhones the same name and icon,
 * which they read from the page itself when added to the home screen.
 */

function headTag(selector: string, make: () => HTMLElement): HTMLElement {
  const found = document.head.querySelector<HTMLElement>(selector)
  if (found) return found
  const made = make()
  document.head.append(made)
  return made
}

export async function linkInstallDetails(supabaseUrl: string, host: string = location.host): Promise<void> {
  const details = await readInstallDetails(supabaseUrl, host)
  headTag('link[rel="manifest"]', () => Object.assign(document.createElement('link'), { rel: 'manifest' })).setAttribute('href', details.href)
  if (details.icon) headTag('link[rel="apple-touch-icon"]', () => Object.assign(document.createElement('link'), { rel: 'apple-touch-icon' })).setAttribute('href', details.icon)
  if (details.shortName) headTag('meta[name="apple-mobile-web-app-title"]', () => Object.assign(document.createElement('meta'), { name: 'apple-mobile-web-app-title' })).setAttribute('content', details.shortName)
  headTag('meta[name="apple-mobile-web-app-capable"]', () => Object.assign(document.createElement('meta'), { name: 'apple-mobile-web-app-capable' })).setAttribute('content', 'yes')
}
