/**
 * Whether a logo has a background of its own, which shows as a box on a coloured screen. A JPG
 * always does; a PNG does when none of its pixels lets the screen through. Read in the browser,
 * from the file itself, before it is uploaded.
 */

/** Some pixel, in RGBA pixel data, lets what is behind it show. */
export function letsThrough(pixels: Uint8ClampedArray): boolean {
  for (let alpha = 3; alpha < pixels.length; alpha += 4) if ((pixels[alpha] ?? 255) < 250) return true
  return false
}

const SAMPLE = 128

/** The image has a solid background. False when it cannot be read: no warning on a guess. */
export async function hasSolidBackground(file: File): Promise<boolean> {
  if (file.type === 'image/jpeg') return true
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, SAMPLE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) return false
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    return !letsThrough(context.getImageData(0, 0, canvas.width, canvas.height).data)
  } catch {
    return false
  }
}
