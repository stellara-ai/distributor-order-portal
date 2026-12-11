import type { Favorite, Reminder, Skip } from '@core/favorites'
import type { SendAnswer } from '@core/scheduledSends'

import type { SendRecord } from '../model'

export type { SendRecord }

/**
 * A favorite as the screens hold it: with the order it was starred from, which shows its star, who set
 * it to send on its own, who kept it, and when an order was last sent from it.
 */
export type KeptFavorite = Favorite & { fromOrder?: string; autoSend?: { by: string }; madeBy?: string; lastOrderedAt?: string }


/** A location's favorites, what is set aside, the person's own reminder there, and the business's clock. */
export interface Favorites {
  favorites: KeptFavorite[]
  skips: Skip[]
  reminder: Reminder | null
  timeZone: string
  /** The location's sends of the last weeks, the newest first. */
  sends: SendRecord[]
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
  /** Its products and quantities, replaced whole; its name, days and sending stay. */
  setFavoriteLines(id: string, lines: NewFavorite['lines']): Promise<void>
  removeFavorite(id: string): Promise<void>
  /** "Not today", for the business's today. */
  skipFavorite(id: string, locationId: string): Promise<void>
  /** No days turns it off. */
  setReminder(reminder: Reminder): Promise<void>
  /** Sends on its own in the person's name, or no longer. */
  setAutoSend(id: string, on: boolean): Promise<void>
  /** Send a held one, don't, stop one told of, or stop the schedule. */
  answerSend(id: string, answer: SendAnswer): Promise<void>
}
