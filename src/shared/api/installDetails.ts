/** A business's install details (its web app manifest), served per address by the manifest server function. */

export interface InstallDetails {
  /** Where the browser reads them. */
  href: string
  shortName?: string
  icon?: string
}

const isManifest = (value: unknown): value is { short_name: string; icons: { src: string }[] } =>
  typeof value === 'object' && value !== null && 'short_name' in value && 'icons' in value && Array.isArray((value as { icons: unknown }).icons)

/** Never fails: without signal or details the app installs with the default name and icon. */
export async function readInstallDetails(supabaseUrl: string, host: string): Promise<InstallDetails> {
  const href = `${supabaseUrl}/functions/v1/manifest?host=${encodeURIComponent(host)}`
  try {
    const response = await fetch(href)
    const manifest: unknown = response.ok ? await response.json() : undefined
    if (!isManifest(manifest)) return { href }
    const icon = manifest.icons.at(-1)?.src
    return { href, shortName: manifest.short_name, ...(icon ? { icon } : {}) }
  } catch (error) {
    console.warn('Reading the install details failed', error)
    return { href }
  }
}
