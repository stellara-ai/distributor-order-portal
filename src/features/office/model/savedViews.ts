/** A saved view as the office's screens show it: a search kept under a name, the person's own or shared with them. */
export interface SavedView {
  id: string
  name: string
  /** The search, as the page's address holds it. */
  search: Record<string, string>
  shared: boolean
  /** Made by the person reading it: only then may they rename, share or remove it. */
  mine: boolean
  /** Who made it, as the office knows them; said on a shared view. */
  maker: string
}

/** What saving a view sends: everything but whose it is, which the server knows. */
export type SavedViewChange = Omit<SavedView, 'mine' | 'maker'>
