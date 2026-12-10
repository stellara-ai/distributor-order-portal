/**
 * Keeps whether the next sign-in code for an address goes by text or by email, for the business
 * whose address the page is on. Needs no sign-in, and answers the same for any address.
 */
export type CodeWay = 'text' | 'email'

export async function chooseSignInWay(host: string, email: string, by: CodeWay): Promise<void> {
  const url = import.meta.env.VITE_SUPABASE_URL
  if (!url) throw new Error('The Supabase settings are missing.')
  const response = await fetch(`${url}/functions/v1/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host, email, by }) })
  if (!response.ok) throw new Error(`Keeping how the code comes failed: ${response.status}`)
}
