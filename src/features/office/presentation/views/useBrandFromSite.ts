import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { SiteBrand, SiteImage } from '@core/brandFromSite'
import { RefusedError } from '@core/orderInput'
import type { BrandImage, SettingKey } from '@core/settings'
import { iconFile, iconGround, isWide, logoFile, markColor, readImage } from '@/shared/brandCanvas'
import { isNotAllowed } from '@/shared/notAllowed'
import { useBrandFromWebsite, useBrandImage } from '../../data/queries'
import type { SettingEdit, SiteOutcome } from '../../model/settings'

/**
 * The business's look taken from its website (owner, 2026-12-04), applied at once: its colors, its
 * logo for light and for dark screens (a wide one also as the wordmark), and its app icon, the
 * site's own or one made from its logo. Each piece goes through the usual settings and image rules;
 * what was there before is kept for Undo, and the old files stay where they were.
 */
export function useBrandFromSite(get: (key: SettingKey) => unknown, save: (changes: SettingEdit[]) => void) {
  const { t } = useI18n()
  const reading = useBrandFromWebsite()
  const upload = useBrandImage()
  const busy = ref(false)
  const outcome = ref<SiteOutcome>()
  const problem = ref<string>()

  /** Said in three parts: the colors, the logo (with the wordmark and the dark-mode ones), the app icon. */
  const part = (key: SettingKey): 'colors' | 'logo' | 'icon' => (key === 'brand.icon' ? 'icon' : /logo|wordmark/i.test(key) ? 'logo' : 'colors')
  const words = { colors: () => t('businessSettings.brand.fromSite.parts.colors'), logo: () => t('businessSettings.brand.fromSite.parts.logo'), icon: () => t('businessSettings.brand.fromSite.parts.icon') }
  const said = (parts: ('colors' | 'logo' | 'icon')[]) => (['colors', 'logo', 'icon'] as const).filter((one) => parts.includes(one)).map((one) => words[one]())

  function failure(error: unknown): string {
    if (isNotAllowed(error)) return t('common.notAllowed')
    const why = error instanceof RefusedError ? error.message : ''
    if (why === 'website') return t('businessSettings.brand.fromSite.badAddress')
    if (why === 'unreachable') return t('businessSettings.brand.fromSite.unreachable')
    if (why === 'nothing_found') return t('businessSettings.brand.fromSite.nothingFound')
    return t('businessSettings.brand.fromSite.failed')
  }

  async function apply(found: SiteBrand) {
    const undo: SettingEdit[] = []
    const set: SettingKey[] = []
    const remember = (key: SettingKey) => {
      if (!undo.some((edit) => edit.key === key)) undo.push({ key, value: get(key) ?? null })
    }
    const keep = async (kind: BrandImage, file: File | undefined) => {
      if (!file) return
      const before = get(`brand.${kind}`) ?? null
      try {
        await upload.mutateAsync({ kind, file })
        undo.push({ key: `brand.${kind}`, value: before })
        set.push(`brand.${kind}`)
      } catch (error) {
        // One image the settings refuse leaves the rest to be set.
        console.error('Keeping an image from the website failed', error)
      }
    }
    const read = (image: SiteImage | undefined) => (image ? readImage(image.data, image.type) : Promise.resolve(undefined))

    const [logo, logoDark, icon] = await Promise.all([read(found.logo), read(found.logoDark), read(found.icon)])
    if (logo) {
      await keep('logo', await logoFile(logo, 'logo'))
      if (isWide(logo)) await keep('wordmark', await logoFile(logo, 'wordmark'))
    }
    if (logoDark) {
      await keep('logoDark', await logoFile(logoDark, 'logo-dark'))
      if (isWide(logoDark)) await keep('wordmarkDark', await logoFile(logoDark, 'wordmark-dark'))
    }
    const mark = icon ?? logo ?? logoDark
    if (mark) await keep('icon', await iconFile(mark, icon ? (found.colors.primary ?? '#ffffff') : iconGround(markColor(mark), found.colors.primary), icon !== undefined))

    // The colors last, together, so the screen changes once.
    const colors: SettingEdit[] = []
    const color = (key: SettingKey, value: string | undefined) => {
      if (!value || value === get(key)) return
      remember(key)
      colors.push({ key, value })
      set.push(key)
    }
    color('brand.primary', found.colors.primary)
    color('brand.bar', found.colors.secondary)
    color('brand.background', found.colors.background)
    if (colors.length > 0) save(colors)

    // Said as not found: what the site did not have, not what it had already.
    const had = { colors: Object.keys(found.colors).length > 0, logo: Boolean(logo ?? logoDark), icon: Boolean(mark) }
    return {
      website: new URL(found.website).hostname.replace(/^www\./, ''),
      set: said(set.map(part)),
      missing: said((['colors', 'logo', 'icon'] as const).filter((one) => !had[one])),
      undo,
    }
  }

  async function take(website: string) {
    if (busy.value) return
    busy.value = true
    problem.value = undefined
    outcome.value = undefined
    try {
      outcome.value = await apply(await reading.mutateAsync(website))
    } catch (error) {
      problem.value = failure(error)
    } finally {
      busy.value = false
    }
  }

  function undo() {
    if (!outcome.value) return
    if (outcome.value.undo.length > 0) save(outcome.value.undo)
    outcome.value = undefined
  }

  return { busy, outcome, problem, take, undo }
}
