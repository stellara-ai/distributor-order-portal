/**
 * Handing a file made on this device to the browser to save, and putting several files in one ZIP.
 * No network: each feature reads what goes in the file from its own data module.
 */

export function saveFile(blob: Blob, name: string) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

/** A spreadsheet's text as a file, saved under its name. */
export const saveCsv = (text: string, name: string) => saveFile(new Blob([text], { type: 'text/csv;charset=utf-8' }), name)

/**
 * One ZIP of the files given, each read only when its turn comes; two with one name get "-2", "-3".
 * The zip library is loaded only when someone makes one.
 */
export async function zipOf(files: readonly { name: string; read: () => Promise<Blob> }[]): Promise<Blob> {
  const { BlobReader, BlobWriter, ZipWriter, configure } = await import('@zip.js/zip.js')
  // The app's security policy allows no worker made from a blob: compress on this thread.
  configure({ useWebWorkers: false })
  const zip = new ZipWriter(new BlobWriter('application/zip'))
  const names = new Set<string>()
  for (const file of files) {
    const dot = file.name.lastIndexOf('.')
    const [stem, ending] = dot > 0 ? [file.name.slice(0, dot), file.name.slice(dot)] : [file.name, '']
    let name = file.name
    for (let copy = 2; names.has(name); copy += 1) name = `${stem}-${copy}${ending}`
    names.add(name)
    await zip.add(name, new BlobReader(await file.read()))
  }
  return zip.close()
}
