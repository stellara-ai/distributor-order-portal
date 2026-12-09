/**
 * What a business lets its customers use beyond placing an order (owner, 2026-12-09): each feature
 * can be turned on or off by the business, and a client may differ from the business. One that is
 * off is hidden on the customer's screens and refused by the server, whoever asks; what a customer
 * set up with it (a favorite's days, a reminder) is kept and comes back when it is turned on again.
 *
 * Pure, no I/O.
 */
import * as z from 'zod'

export const customerFeatures = ['favorites', 'reminders', 'schedules', 'autoSend', 'pictureView', 'suggestFavorites'] as const
export type CustomerFeature = (typeof customerFeatures)[number]
export type CustomerFeatures = Record<CustomerFeature, boolean>

/** On unless a business turns it off; an order that sends on its own is off unless it turns it on. */
export const featureDefaults: Readonly<CustomerFeatures> = {
  favorites: true,
  reminders: true,
  schedules: true,
  autoSend: false,
  pictureView: true,
  suggestFavorites: true,
}

/** What a feature needs on to work: a schedule is a favorite's, sending on its own is a schedule's. */
export const featureNeeds: Readonly<Partial<Record<CustomerFeature, CustomerFeature>>> = {
  schedules: 'favorites',
  autoSend: 'schedules',
  suggestFavorites: 'favorites',
}

/** Kept as set: only answers that are valid; anything else is as the level above says. */
export function keptFeatures(saved: unknown): Partial<CustomerFeatures> {
  if (typeof saved !== 'object' || saved === null) return {}
  const record = saved as Record<string, unknown>
  return Object.fromEntries(customerFeatures.flatMap((feature) => (typeof record[feature] === 'boolean' ? [[feature, record[feature]]] : [])))
}

/** What the business says, each feature its default where it has not said. */
export const businessFeatures = (business: Partial<CustomerFeatures>): CustomerFeatures => ({ ...featureDefaults, ...business })

/**
 * The features in force for a client's people: the client's own answer, else the business's, else the
 * default; then a feature whose need is off is off too.
 */
export function featuresInForce(business: Partial<CustomerFeatures>, client: Partial<CustomerFeatures> = {}): CustomerFeatures {
  const chosen: CustomerFeatures = { ...featureDefaults, ...business, ...client }
  const on = (feature: CustomerFeature): boolean => chosen[feature] && (featureNeeds[feature] === undefined || on(featureNeeds[feature]))
  return Object.fromEntries(customerFeatures.map((feature) => [feature, on(feature)])) as CustomerFeatures
}

/** Whether a reminder to order, or a favorite's "ready to send", may go out where these are in force. */
export const askedNoticeAllowed = (event: 'order_reminder' | 'favorite_ready', features: CustomerFeatures): boolean =>
  event === 'order_reminder' ? features.reminders : features.schedules

/** A client's own answers to save; null puts the business's back. */
export const clientFeaturesInput = z.strictObject({
  clientId: z.uuid(),
  ...Object.fromEntries(customerFeatures.map((feature) => [feature, z.boolean().nullable().optional()])),
}) as z.ZodType<{ clientId: string } & { [K in CustomerFeature]?: boolean | null }>

/** How products show on a tablet or computer where the Pictures view is on: rows, or large photos. Each person's own; a phone keeps rows. */
export const productLooks = ['list', 'pictures'] as const
export type ProductLook = (typeof productLooks)[number]
