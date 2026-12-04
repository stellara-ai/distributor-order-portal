import type { Favorite, Reminder, Skip } from '@core/favorites'

/** A favorite as the screens hold it: with the order it was starred from, which shows its star. */
export type KeptFavorite = Favorite & { fromOrder?: string }

/** A location's favorites, what is set aside, the person's own reminder there, and the business's clock. */
export interface Favorites {
  favorites: KeptFavorite[]
  skips: Skip[]
  reminder: Reminder | null
  timeZone: string
}

export interface NewFavorite {
  id: string
  locationId: string
  name: string
  lines: { productId: string; quantity: number }[]
  fromOrder?: string
}

export interface FavoriteChange {
  id: string
  locationId: string
  name: string
  days: Favorite['days']
  at: string
}

/** What favorites and reminders read and write; every write goes through the server's use cases. */
export interface FavoritesSource {
  getFavorites(locationId: string): Promise<Favorites>
  /** Safe to call again: the device makes the id. */
  saveFavorite(favorite: NewFavorite): Promise<void>
  setFavorite(change: FavoriteChange): Promise<void>
  removeFavorite(id: string): Promise<void>
  /** "Not today", for the business's today. */
  skipFavorite(id: string, locationId: string): Promise<void>
  /** No days turns it off. */
  setReminder(reminder: Reminder): Promise<void>
}
