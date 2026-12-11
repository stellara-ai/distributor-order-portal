import type { DeliveryTimeSetting } from '@core/delivery'
import { deliverySetting } from '@core/deliverySetting'
import type { Weekday } from '@core/ordering'
import * as z from 'zod'

import { type ProductLook, productLooks } from '@core/customerFeatures'

import type { BusinessBrand } from '../brand'
import type { Person } from '../person'
import { api } from './client'

// The colors are checked again where they reach the page (`shared/brand.ts`).
const branding = z.object({
  primary: z.string().optional(),
  onPrimary: z.string().optional(),
  bar: z.string().optional(),
  barStyle: z.string().optional(),
  barColor: z.string().optional(),
  bottomBar: z.string().optional(),
  neutral: z.string().optional(),
  greyColor: z.string().optional(),
  glass: z.unknown().optional(),
  card: z.unknown().optional(),
  productCard: z.unknown().optional(),
  favoriteCard: z.unknown().optional(),
  fieldStyle: z.string().optional(),
  buttonDepth: z.string().optional(),
  topBarDepth: z.string().optional(),
  topBarFlatAtRest: z.boolean().optional(),
  actionsTint: z.string().optional(),
  primaryText: z.string().optional(),
  secondaryText: z.string().optional(),
  shape: z.string().optional(),
  font: z.string().optional(),
  onBar: z.string().optional(),
  barDark: z.string().optional(),
  onBarDark: z.string().optional(),
  background: z.string().optional(),
  iconPath: z.string().optional(),
  wordmarkPath: z.string().optional(),
  wordmarkDarkPath: z.string().optional(),
  productPhotos: z.boolean().optional(),
})
const businessRow = z.object({
  id: z.string(),
  name: z.string(),
  address: z.array(z.string()),
  email: z.string(),
  phone: z.string(),
  branding,
  time_zone: z.string(),
  delivery_weekdays: z.array(z.custom<Weekday>((day) => Number.isInteger(day) && Number(day) >= 0 && Number(day) <= 6)),
  delivery_times: deliverySetting,
  order_cutoff: z.string().nullable(),
  client_signing: z.boolean(),
})
const membershipRow = z.object({ name: z.string(), email: z.string(), product_look: z.enum(productLooks), client_id: z.string().nullable(), clients: z.object({ client_signing: z.boolean().nullable() }).nullable(), businesses: businessRow })

/** The person's place in a business, and what every member may read about that business. */
export interface Place {
  person: Person
  clientId: string | null
  /** The client signs on their own devices. */
  clientSigning: boolean
  /** List or pictures, the person's own. */
  productLook: ProductLook
  business: {
    id: string
    name: string
    address: string[]
    email: string
    phone: string
    brand: BusinessBrand
    timeZone: string
    deliveryWeekdays: Weekday[]
    deliveryTimes: DeliveryTimeSetting
    /** Orders for a delivery day are in by this time ("HH:MM") the day before; none when the business has no cutoff. */
    cutoff: string | null
  }
}

/** The brand as the screens take it: its colors, and its bar images as public addresses. */
function brandOf(name: string, { iconPath, wordmarkPath, wordmarkDarkPath, ...colors }: z.infer<typeof branding>): BusinessBrand {
  const address = (path: string | undefined) => (path ? api().storage.from('brand').getPublicUrl(path).data.publicUrl : undefined)
  const mark = { icon: address(iconPath), wordmark: address(wordmarkPath), wordmarkDark: address(wordmarkDarkPath) }
  const given = Object.fromEntries(Object.entries(mark).filter(([, url]) => url !== undefined))
  return { name, ...colors, ...(Object.keys(given).length > 0 ? { mark: given } : {}) }
}

/**
 * The business the signed-in person opens: their first, until each business has its own address.
 * `client` is one of a client's people; `admin` and `staff` are the business's own people (the office
 * or a driver), whose role says what they may do there.
 */
export async function placeOf(role: 'admin' | 'client' | 'staff'): Promise<Place> {
  const { data: session } = await api().auth.getSession()
  const userId = session.session?.user.id
  if (!userId) throw new Error('Nobody is signed in.')
  const mine = api()
    .from('memberships')
    .select('name, email, product_look, client_id, clients (client_signing), businesses (id, name, address, email, phone, branding, time_zone, delivery_weekdays, delivery_times, order_cutoff, client_signing)')
    .eq('user_id', userId)
  const { data, error } = await (role === 'client' ? mine.not('client_id', 'is', null) : mine.is('client_id', null))
    .is('removed_at', null)
    .order('created_at')
    .limit(1)
  if (error) throw new Error(`Reading the business failed: ${error.code}`)
  const [row] = z.array(membershipRow).parse(data)
  if (!row) throw new Error(`The person is not a ${role} of any business.`)
  const { id, name, address, email, phone } = row.businesses
  return {
    person: { name: row.name, email: row.email },
    clientId: row.client_id,
    productLook: row.product_look,
    clientSigning: row.clients?.client_signing ?? row.businesses.client_signing,
    business: {
      id,
      name,
      address,
      email,
      phone,
      brand: brandOf(name, row.businesses.branding),
      timeZone: row.businesses.time_zone,
      deliveryWeekdays: row.businesses.delivery_weekdays,
      deliveryTimes: row.businesses.delivery_times,
      cutoff: row.businesses.order_cutoff?.slice(0, 5) ?? null,
    },
  }
}
