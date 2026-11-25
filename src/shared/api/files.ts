import { api } from './client'

const LINK_SECONDS = 900

/** A link to a private file that the signed-in person may read, good for a quarter of an hour. */
export async function fileLink(bucket: string, path: string): Promise<string> {
  const { data, error } = await api().storage.from(bucket).createSignedUrl(path, LINK_SECONDS)
  if (error) throw new Error('Linking to the file failed')
  return data.signedUrl
}
