/** The longest side a photo is sent at: enough to read a signed page, small enough for a weak signal. */
const LONGEST = 1600

/** A photo made smaller, as a JPG in base64. */
export async function smallPhoto(file: File): Promise<string | undefined> {
  const picture = await createImageBitmap(file)
  const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  canvas.getContext('2d')?.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return canvas.toDataURL('image/jpeg', 0.8).split(',')[1]
}
