import { readBusinessFront } from '@/shared/api/businessFront'
import { readInstallDetails } from '@/shared/api/installDetails'
import { homeScreenName } from '@/shared/install'

/**
 * Points the browser at this business's install details and gives iPhones the same name and icon,
 * which they read from the page itself when added to the home screen. The browser tab takes the
 * business's icon as well, once it has one.
 */

function headTag(selector: string, make: () => HTMLElement): HTMLElement {
  const found = document.head.querySelector<HTMLElement>(selector)
  if (found) return found
  const made = make()
  document.head.append(made)
  return made
}

export async function linkInstallDetails(supabaseUrl: string, host: string = location.host): Promise<void> {
  // At an address that is no business's (or unreadable), the banner says "the app", not the default name.
  const [details, business] = await Promise.all([readInstallDetails(supabaseUrl, host), readBusinessFront(host).catch(() => null)])
  headTag('link[rel="manifest"]', () => Object.assign(document.createElement('link'), { rel: 'manifest' })).setAttribute('href', details.href)
  if (details.icon) {
    headTag('link[rel="apple-touch-icon"]', () => Object.assign(document.createElement('link'), { rel: 'apple-touch-icon' })).setAttribute('href', details.icon)
    // The browser tab shows the business's own icon too, in place of Stellara's. Stellara's icons are
    // the app's own files; a business's is kept in Supabase's storage, on another address.
    if (new URL(details.icon, location.href).origin !== location.origin) {
      const tab = headTag('link[rel="icon"]', () => Object.assign(document.createElement('link'), { rel: 'icon' }))
      tab.removeAttribute('sizes')
      tab.setAttribute('type', 'image/png')
      tab.setAttribute('href', details.icon)
    }
  }
  homeScreenName.value = business ? details.shortName : undefined
  if (details.shortName) headTag('meta[name="apple-mobile-web-app-title"]', () => Object.assign(document.createElement('meta'), { name: 'apple-mobile-web-app-title' })).setAttribute('content', details.shortName)
  headTag('meta[name="apple-mobile-web-app-capable"]', () => Object.assign(document.createElement('meta'), { name: 'apple-mobile-web-app-capable' })).setAttribute('content', 'yes')
}
