/**
 * Turning images taken from a business's website into the app's own files, in the browser: a
 * logo of any kind the web uses (SVG, WebP, PNG, JPG, an icon file) becomes a PNG the brand
 * settings keep, and an app icon is made as phones want it, a 512-pixel square: the site's own
 * icon filling it, or, when the site has none, its logo centered on a ground it shows up on.
 */
import { contrast } from '@core/contrast'

import { letsThrough } from './imageTransparency'

const MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', ico: 'image/x-icon' } as const
export type WebImageType = keyof typeof MIME

/** The brand settings keep files up to this size. */
const MAX_BYTES = 1_000_000
const ICON = 512
/** A logo this much wider than tall is the business's name written out: a wordmark. */
const WIDE = 2.2

/** An SVG without a size of its own is given one from its drawing area, so it can be drawn at all. */
function sized(svg: string): string {
  const open = svg.slice(0, svg.indexOf('>') + 1)
  if (/\swidth\s*=/.test(open) && /\sheight\s*=/.test(open)) return svg
  const box = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(open)
  const width = Number(box?.[1] ?? 300)
  const height = Number(box?.[2] ?? 150)
  const scale = 1000 / Math.max(width, height, 1)
  return svg.replace(/^([\s\S]*?<svg\b)/i, `$1 width="${Math.round(width * scale)}" height="${Math.round(height * scale)}"`)
}

/** The image, ready to draw; undefined when the browser cannot read it. */
export async function readImage(data: string, type: WebImageType): Promise<HTMLImageElement | undefined> {
  let source = `data:${MIME[type]};base64,${data}`
  if (type === 'svg') {
    try {
      const text = new TextDecoder().decode(Uint8Array.from(atob(data), (character) => character.charCodeAt(0)))
      source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized(text))}`
    } catch {
      return undefined
    }
  }
  const image = new Image()
  image.src = source
  try {
    await image.decode()
  } catch {
    return undefined
  }
  return image.naturalWidth > 0 && image.naturalHeight > 0 ? image : undefined
}

/** A logo wide enough to be the name written out. */
export function isWide(image: HTMLImageElement): boolean {
  return image.naturalWidth / image.naturalHeight >= WIDE
}

function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } | undefined {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext('2d')
  return context ? { canvas, context } : undefined
}

const blobOf = (canvas: HTMLCanvasElement) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))

/** The logo as a PNG no wider or taller than `side`, smaller again until it fits the size kept. */
export async function logoFile(image: HTMLImageElement, name: string, side = 1200): Promise<File | undefined> {
  for (let limit = side; limit >= 300; limit = Math.round(limit * 0.7)) {
    const scale = limit / Math.max(image.naturalWidth, image.naturalHeight)
    // A drawing grows to the size wanted; a picture is never blown up past its own.
    const fit = image.src.startsWith('data:image/svg') ? scale : Math.min(1, scale)
    const drawn = canvasOf(image.naturalWidth * fit, image.naturalHeight * fit)
    if (!drawn) return undefined
    drawn.context.drawImage(image, 0, 0, drawn.canvas.width, drawn.canvas.height)
    const blob = await blobOf(drawn.canvas)
    if (blob && blob.size <= MAX_BYTES) return new File([blob], `${name}.png`, { type: 'image/png' })
  }
  return undefined
}

/** The average color of what the image draws (its see-through parts left out); undefined when it draws nothing. */
export function markColor(image: HTMLImageElement): string | undefined {
  const drawn = canvasOf(48, 48)
  if (!drawn) return undefined
  drawn.context.drawImage(image, 0, 0, 48, 48)
  const pixels = drawn.context.getImageData(0, 0, 48, 48).data
  let red = 0
  let green = 0
  let blue = 0
  let count = 0
  for (let at = 0; at < pixels.length; at += 4) {
    if ((pixels[at + 3] ?? 0) < 128) continue
    red += pixels[at] ?? 0
    green += pixels[at + 1] ?? 0
    blue += pixels[at + 2] ?? 0
    count++
  }
  if (count === 0) return undefined
  const part = (sum: number) => Math.round(sum / count).toString(16).padStart(2, '0')
  return `#${part(red)}${part(green)}${part(blue)}`
}

/** A ground the logo shows up on: the main color when it does, else white, else near black. */
export function iconGround(mark: string | undefined, primary: string | undefined): string {
  const grounds = [primary, '#ffffff', '#111827'].filter((ground): ground is string => Boolean(ground))
  if (!mark) return grounds[0] ?? '#ffffff'
  return grounds.find((ground) => contrast(mark, ground) >= 2) ?? '#ffffff'
}

/**
 * The app icon, a 512-pixel square PNG. The site's own icon fills it when it is solid; one that
 * lets the screen through, or a logo, sits centered on its ground.
 */
export async function iconFile(image: HTMLImageElement, ground: string, ownIcon: boolean): Promise<File | undefined> {
  const drawn = canvasOf(ICON, ICON)
  if (!drawn) return undefined
  const { canvas, context } = drawn
  const probe = canvasOf(32, 32)
  probe?.context.drawImage(image, 0, 0, 32, 32)
  const solid = ownIcon && probe !== undefined && !letsThrough(probe.context.getImageData(0, 0, 32, 32).data)
  context.fillStyle = ground
  context.fillRect(0, 0, ICON, ICON)
  context.imageSmoothingQuality = 'high'
  const room = solid ? ICON : ICON * (ownIcon ? 0.8 : 0.68)
  const scale = solid ? Math.max(room / image.naturalWidth, room / image.naturalHeight) : Math.min(room / image.naturalWidth, room / image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale
  context.drawImage(image, (ICON - width) / 2, (ICON - height) / 2, width, height)
  const blob = await blobOf(canvas)
  return blob && blob.size <= MAX_BYTES ? new File([blob], 'icon.png', { type: 'image/png' }) : undefined
}
