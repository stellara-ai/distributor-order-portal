import { photoSizes } from '@core/products'

/** The largest centered square of a picture: where to cut it from. */
export function squareCrop(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height)
  return { x: Math.round((width - side) / 2), y: Math.round((height - side) / 2), side }
}

/** A canvas as WebP, or as JPEG where the browser cannot write WebP (older Safari). */
async function encoded(canvas: HTMLCanvasElement): Promise<Blob> {
  const as = (type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
  const webp = await as('image/webp', 0.82)
  if (webp?.type === 'image/webp') return webp
  const jpeg = await as('image/jpeg', 0.85)
  if (!jpeg) throw new Error('The browser could not write the photo.')
  return jpeg
}

/**
 * A product photo in its two sizes from any picture the browser can read (a phone's camera
 * picture included): the centered square, 512 for a large view and 128 for lists. Throws when the
 * browser cannot read the file.
 */
export async function squarePhotos(picture: Blob): Promise<{ large: Blob; thumb: Blob }> {
  const bitmap = await createImageBitmap(picture)
  try {
    const crop = squareCrop(bitmap.width, bitmap.height)
    const draw = (size: number) => {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const context = canvas.getContext('2d')
      if (!context) throw new Error('The browser could not draw the photo.')
      context.imageSmoothingQuality = 'high'
      context.drawImage(bitmap, crop.x, crop.y, crop.side, crop.side, 0, 0, size, size)
      return encoded(canvas)
    }
    return { large: await draw(photoSizes.large), thumb: await draw(photoSizes.thumb) }
  } finally {
    bitmap.close()
  }
}
