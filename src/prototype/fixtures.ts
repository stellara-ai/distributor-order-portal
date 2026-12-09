/**
 * Invented data for the ordering prototype. No name, product, price or person
 * here belongs to a real business or client. Never imported outside `prototype/`.
 */

import { type DeliveryTime, type DeliveryTimeSetting, noDeliveryTimes } from '@core/delivery'
import type { Cents } from '@core/money'
import type { IsoDate, Weekday } from '@core/ordering'

import type { OfficeLocation } from '@/features/office/model'
import type { Catalog, Location, OrderPerson, OrderStatus, PastOrder, Product } from '@/features/ordering/model'

export type DatasetId = 'demo' | 'worst' | 'new' | 'one'
export const datasetIds: readonly DatasetId[] = ['demo', 'worst', 'new', 'one']

export interface Dataset {
  /** The locations the demo chef's membership lists. */
  locations: Location[]
  /** Every location the business delivers to, which the office sees, with its ordering contact. Includes `locations`. */
  officeLocations: OfficeLocation[]
  /** The signed-in chef, who sends the orders made on this device. */
  chef: OrderPerson
  deliveryWeekdays: Weekday[]
  /** The office's setting until it is changed on this device. */
  deliveryTimes: DeliveryTimeSetting
  catalog: Catalog
  /** Newest first. "Your usual" is computed from it, as the server will from real orders. */
  history: Record<string, PastOrder[]>
}

const everyDay: Weekday[] = [0, 1, 2, 3, 4, 5, 6]

const { periods: usualPeriods, exact: usualExact } = noDeliveryTimes
const allTimes: DeliveryTimeSetting = {
  periods: {
    morning: { ...usualPeriods.morning, offered: true },
    afternoon: { ...usualPeriods.afternoon, offered: true },
    evening: { ...usualPeriods.evening, offered: true },
  },
  exact: { ...usualExact, offered: true },
}
/** Hours that take the most room to write, and an exact time at any hour. */
const longTimes: DeliveryTimeSetting = {
  periods: {
    morning: { offered: true, from: '05:30', to: '11:30' },
    afternoon: { offered: true, from: '11:30', to: '17:30' },
    evening: { offered: true, from: '17:30', to: '22:30' },
  },
  exact: { offered: true, from: '00:00', to: '23:30' },
}
const onlyExact: DeliveryTimeSetting = { ...noDeliveryTimes, exact: { ...usualExact, offered: true } }

function product(id: string, en: string, es: string, unitEn: string, unitEs: string, categoryId: string, unitPrice: Cents | null): Product {
  return { id, name: { en, es }, unit: { en: unitEn, es: unitEs }, categoryId, unitPrice }
}


/**
 * Stand-ins for photos a business would upload: a flat tile in the food's color,
 * drawn here so the prototype shows the photo slot without using anyone's pictures.
 */
function photo(ground: string, food: string, width = 96, height = 96): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${ground}"/><ellipse cx="${width / 2}" cy="${height / 2}" rx="${Math.min(width, height) * 0.32}" ry="${Math.min(width, height) * 0.26}" fill="${food}"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const photos: Record<string, string> = {
  romaine: photo('#e8f2df', '#5d9b3a'),
  onion: photo('#f6eedc', '#d9a441'),
  tomato: photo('#f8e3df', '#cf3b2b'),
  cilantro: photo('#e3f0e0', '#3f8a3a'),
  lime: photo('#e9f3dc', '#6fae2e'),
  potato: photo('#f1e9dc', '#b08654'),
  banana: photo('#fbf3d6', '#e8c43a'),
  pepper: photo('#e3f0de', '#3e8f2f'),
  milk: photo('#eef2f6', '#ffffff'),
  eggs: photo('#f4ede2', '#e9d6b8'),
  mozzarella: photo('#f6f3ea', '#f1e7c8'),
  butter: photo('#fbf5dc', '#f1d77a'),
  cuban: photo('#f3e7d6', '#c98a45'),
  rolls: photo('#f3e7d6', '#d29a58'),
  tortilla: photo('#f6efe1', '#e6cf9c'),
  chicken: photo('#f8e9e4', '#e9b4a0'),
  beef: photo('#f6e1df', '#a8392f'),
  pork: photo('#f8e6e2', '#d9897a'),
  rice: photo('#f4f2ec', '#f8f6ef'),
  beans: photo('#ece6e4', '#3b2a2a'),
  oil: photo('#f8f3dc', '#e3c84f'),
}

const categories = [
  { id: 'produce', name: { en: 'Produce', es: 'Frutas y verduras' } },
  { id: 'dairy', name: { en: 'Dairy and eggs', es: 'Lácteos y huevos' } },
  { id: 'bakery', name: { en: 'Bakery', es: 'Panadería' } },
  { id: 'meat', name: { en: 'Meat and poultry', es: 'Carnes y aves' } },
  { id: 'dry', name: { en: 'Dry goods', es: 'Abarrotes' } },
]

/** What a business might say about a few products, to show where it appears. */
const descriptions: Record<string, { en: string; es: string }> = {
  romaine: { en: 'Washed and trimmed, ready to cut. Grown in Florida in winter.', es: 'Lavados y limpios, listos para cortar. De Florida en invierno.' },
  tomato: { en: 'Firm, for sauces and salsa. Ripens in 2 to 3 days at room temperature.', es: 'Firmes, para salsas. Maduran en 2 o 3 días a temperatura ambiente.' },
  eggs: { en: 'Grade A, cage free.', es: 'Grado A, de gallinas libres.' },
  cuban: { en: 'Baked every morning; delivered the same day.', es: 'Horneado cada mañana; se entrega el mismo día.' },
}

const products: Product[] = [
  product('romaine', 'Romaine hearts', 'Corazones de lechuga romana', 'Case · 24 ct', 'Caja · 24 u', 'produce', 3850),
  product('onion', 'Yellow onions', 'Cebollas amarillas', 'Bag · 50 lb', 'Saco · 50 lb', 'produce', 2790),
  product('tomato', 'Roma tomatoes', 'Tomates roma', 'Case · 25 lb', 'Caja · 25 lb', 'produce', 3125),
  product('cilantro', 'Cilantro', 'Cilantro', 'Case · 30 bunches', 'Caja · 30 manojos', 'produce', 2240),
  product('lime', 'Limes', 'Limones', 'Case · 40 lb', 'Caja · 40 lb', 'produce', 3460),
  product('potato', 'Russet potatoes', 'Papas russet', 'Bag · 50 lb', 'Saco · 50 lb', 'produce', 2615),
  product('banana', 'Bananas', 'Plátanos', 'Case · 40 lb', 'Caja · 40 lb', 'produce', 2480),
  product('pepper', 'Green bell peppers', 'Pimientos verdes', 'Case · 25 lb', 'Caja · 25 lb', 'produce', 2975),
  product('milk', 'Whole milk', 'Leche entera', 'Gallon', 'Galón', 'dairy', 419),
  product('milk-half', 'Whole milk', 'Leche entera', 'Half gallon', 'Medio galón', 'dairy', 245),
  product('eggs', 'Large eggs', 'Huevos grandes', 'Case · 15 dozen', 'Caja · 15 docenas', 'dairy', 5280),
  product('mozzarella', 'Shredded mozzarella', 'Mozzarella rallada', 'Bag · 5 lb', 'Bolsa · 5 lb', 'dairy', 1875),
  product('butter', 'Unsalted butter', 'Mantequilla sin sal', 'Case · 36 lb', 'Caja · 36 lb', 'dairy', 9840),
  product('yogurt', 'Plain yogurt', 'Yogur natural', 'Tub · 32 oz', 'Envase · 32 oz', 'dairy', 515),
  product('cuban', 'Cuban bread', 'Pan cubano', 'Each', 'Unidad', 'bakery', 189),
  product('rolls', 'Dinner rolls', 'Panecillos', 'Bag · 12 ct', 'Bolsa · 12 u', 'bakery', 465),
  product('wheat', 'Whole wheat bread', 'Pan integral', 'Loaf', 'Barra', 'bakery', 375),
  product('tortilla', 'Flour tortillas, 10 inch', 'Tortillas de harina, 10 pulgadas', 'Pack · 12 ct', 'Paquete · 12 u', 'bakery', 398),
  product('chicken', 'Chicken breast, boneless', 'Pechuga de pollo deshuesada', 'Case · 40 lb', 'Caja · 40 lb', 'meat', 11960),
  product('beef', 'Ground beef 80/20', 'Carne molida 80/20', 'Case · 20 lb', 'Caja · 20 lb', 'meat', 8450),
  product('pork', 'Pork shoulder', 'Paleta de cerdo', 'Pound', 'Libra', 'meat', 289),
  product('turkey', 'Sliced turkey breast', 'Pechuga de pavo rebanada', 'Pack · 2 lb', 'Paquete · 2 lb', 'meat', 1395),
  product('rice', 'Long grain rice', 'Arroz de grano largo', 'Bag · 50 lb', 'Saco · 50 lb', 'dry', 3290),
  product('beans', 'Black beans', 'Frijoles negros', 'Case · 6 cans', 'Caja · 6 latas', 'dry', 2140),
  product('oil', 'Vegetable oil', 'Aceite vegetal', 'Jug · 35 lb', 'Garrafa · 35 lb', 'dry', 4350),
  product('flour', 'All-purpose flour', 'Harina de trigo', 'Bag · 50 lb', 'Saco · 50 lb', 'dry', 2390),
  product('coffee', 'Espresso coffee', 'Café espresso', 'Case · 12 bags', 'Caja · 12 bolsas', 'dry', null),
].map((item) => ({ ...item, ...(photos[item.id] ? { photo: photos[item.id] } : {}), ...(descriptions[item.id] ? { description: descriptions[item.id] } : {}) }))

/** The calendar day a number of days before (negative: after) another. */
function daysBefore(today: IsoDate, days: number): IsoDate {
  const [year, month, day] = today.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10)
}

/** An order placed some days ago, at about 9 in the morning in Miami, for the next day. */
function pastOrder(
  reference: string,
  locationId: string,
  placedBy: OrderPerson,
  today: IsoDate,
  daysAgo: number,
  status: OrderStatus,
  lines: [string, number][],
  catalog: Product[],
  options: { at?: string; deliverInDays?: number; requests?: [string, number][]; time?: DeliveryTime; note?: string } = {},
): PastOrder {
  // `at` is the time sent, in UTC: 13:00 is 8 in the morning in Miami.
  const sentAt = `${daysBefore(today, daysAgo)}T${options.at ?? '14:00'}:00Z`
  return {
    reference,
    locationId,
    placedBy,
    sentAt,
    deliveryDate: daysBefore(today, daysAgo - (options.deliverInDays ?? 1)),
    ...(options.time ? { deliveryTime: options.time } : {}),
    status,
    revision: 1,
    // The office invoiced it half an hour after it was sent.
    ...(status === 'confirmed' || status === 'delivered' ? { confirmedAt: new Date(Date.parse(sentAt) + 30 * 60_000).toISOString() } : {}),
    // A delivered order was signed for mid-morning on its delivery day (15:30 UTC is 10:30 in Miami).
    ...(status === 'delivered' ? { deliveredAt: `${daysBefore(today, daysAgo - (options.deliverInDays ?? 1))}T15:30:00Z` } : {}),
    note: options.note ?? '',
    requests: (options.requests ?? []).map(([text, quantity], index) => ({ id: `${reference}-r${index}`, text, quantity: quantity * 1000 })),
    lines: lines.map(([productId, quantity]) => {
      const found = catalog.find((item) => item.id === productId)
      if (!found) throw new Error(`Prototype data names a product that does not exist: ${productId}`)
      return { productId, name: found.name, unit: found.unit, unitPrice: found.unitPrice, quantity: quantity * 1000 }
    }),
  }
}

// Invented people and numbers: 555-0100 to 555-0199 are set aside for fiction, and example.com never delivers mail.
const demoLocations: OfficeLocation[] = [
  { id: 'demo-main', name: 'Main kitchen', clientName: 'The hospital group', phone: '+13055550100', email: 'main.kitchen@example.com' },
  // No phone for the cafeteria: someone there without their own has only an email.
  { id: 'demo-cafe', name: 'Staff cafeteria', clientName: 'The hospital group', email: 'cafeteria@example.com' },
]

const maria: OrderPerson = { name: 'María López', email: 'maria.lopez@example.com', phone: '+13055550142' }
// No phone of his own: the office reaches him through the main kitchen's.
const luis: OrderPerson = { name: 'Luis Pérez', email: 'luis.perez@example.com' }

/** Who sends each location's orders, unless an order names someone else. */
const senders: Record<string, OrderPerson> = {
  'demo-main': maria,
  'demo-cafe': { name: 'Daniel Ortiz', email: 'daniel.ortiz@example.com' },
  'demo-peds': { name: 'Grace Kim', email: 'grace.kim@example.com', phone: '+13055550157' },
  'demo-er': { name: 'Ahmed Hassan', email: 'ahmed.hassan@example.com' },
  'demo-night': { name: 'Rosa Jiménez', email: 'rosa.jimenez@example.com', phone: '+13055550163' },
  'riverside-kitchen': { name: 'Tom Becker', email: 'tom.becker@example.com' },
  'bayfront-banquet': { name: 'Sofía Marín', email: 'sofia.marin@example.com', phone: '+17865550125' },
}

// Locations the office sees but the demo chef does not: other kitchens of the same
// client, and two other invented clients.
const officeOnlyLocations: OfficeLocation[] = [
  { id: 'demo-peds', name: 'Pediatric wing cafeteria', clientName: 'The hospital group', phone: '+13055550101' },
  { id: 'demo-er', name: 'Emergency department pantry', clientName: 'The hospital group', phone: '+13055550102' },
  { id: 'demo-night', name: 'Night shift kitchen', clientName: 'The hospital group', phone: '+13055550103' },
  { id: 'riverside-kitchen', name: 'Kitchen', clientName: 'Riverside senior living', phone: '+17865550110', email: 'kitchen@riverside.example.com' },
  { id: 'bayfront-banquet', name: 'Banquet kitchen', clientName: 'Bayfront hotel', email: 'banquets@bayfront.example.com' },
]

// Five weeks of orders. The last one, 35 days back, falls outside the four-week
// window, so its bananas, whole wheat bread and pork are only in the full list.
function demo(today: IsoDate): Dataset {
  const main = (reference: string, daysAgo: number, status: OrderStatus, lines: [string, number][], by = maria) =>
    pastOrder(reference, 'demo-main', by, today, daysAgo, status, lines, products)
  const at = (
    reference: string,
    locationId: string,
    daysAgo: number,
    status: OrderStatus,
    lines: [string, number][],
    { by, ...options }: Parameters<typeof pastOrder>[8] & { by?: OrderPerson } = {},
  ) => pastOrder(reference, locationId, by ?? senders[locationId] ?? maria, today, daysAgo, status, lines, products, options)
  return {
    locations: demoLocations,
    officeLocations: [...demoLocations, ...officeOnlyLocations],
    chef: maria,
    deliveryWeekdays: everyDay,
    deliveryTimes: allTimes,
    catalog: { categories, products },
    // Today's orders are what the office inbox opens on: new ones to confirm, some needing a look.
    history: {
      'demo-main': [
        at('1050', 'demo-main', 0, 'sent', [['romaine', 2], ['milk', 24], ['eggs', 2], ['cuban', 30], ['chicken', 3]], { at: '11:40', by: luis, note: 'Deliver to the back door, please. Ring the bell twice.' }),
        main('1043', 3, 'delivered', [['romaine', 3], ['onion', 2], ['cilantro', 1], ['milk', 30], ['yogurt', 12], ['cuban', 35], ['chicken', 3]], luis),
        main('1031', 6, 'delivered', [['tomato', 4], ['lime', 2], ['pepper', 1], ['eggs', 2], ['rolls', 8], ['rice', 1], ['beans', 4]]),
        main('1019', 10, 'delivered', [['romaine', 2], ['potato', 2], ['milk', 24], ['mozzarella', 6], ['beef', 2], ['oil', 1], ['coffee', 2]]),
        main('1008', 13, 'delivered', [['onion', 2], ['milk', 28], ['tortilla', 10], ['turkey', 6]]),
        main('0991', 20, 'delivered', [['butter', 1], ['flour', 1]]),
        main('0950', 35, 'delivered', [['banana', 3], ['wheat', 4], ['pork', 10]]),
      ],
      'demo-cafe': [
        at('1048', 'demo-cafe', 0, 'sent', [['milk', 12], ['eggs', 1], ['yogurt', 6], ['rolls', 4]], { at: '13:15' }),
        at('1040', 'demo-cafe', 4, 'confirmed', [['milk', 12], ['eggs', 1], ['yogurt', 6], ['rolls', 4], ['coffee', 1]]),
      ],
      'demo-peds': [
        at('1047', 'demo-peds', 0, 'sent', [['tomato', 3], ['mozzarella', 4], ['milk', 20], ['rolls', 6], ['coffee', 2]], { at: '12:58', time: { kind: 'period', period: 'afternoon', from: '12:00', to: '17:00' } }),
      ],
      'demo-er': [
        at('1044', 'demo-er', 1, 'confirmed', [['milk', 6], ['yogurt', 4], ['banana', 1]], { at: '15:20', deliverInDays: 2, note: 'Any brand of yogurt is fine.' }),
        // Late: due yesterday and never confirmed, though every price is set.
        at('1042', 'demo-er', 2, 'sent', [['milk', 4], ['eggs', 1], ['wheat', 2]], { at: '16:10' }),
      ],
      'demo-night': [
        at('1045', 'demo-night', 0, 'sent', [['milk', 8], ['eggs', 1], ['wheat', 4], ['turkey', 2]], { at: '14:00', deliverInDays: 2 }),
      ],
      'riverside-kitchen': [
        at('1046', 'riverside-kitchen', 0, 'sent', [['romaine', 4], ['onion', 3], ['potato', 4], ['milk', 36], ['eggs', 3], ['butter', 1], ['wheat', 12], ['chicken', 4], ['rice', 2], ['beans', 6], ['oil', 2]], { at: '12:30' }),
      ],
      'bayfront-banquet': [
        at('1049', 'bayfront-banquet', 0, 'sent', [['romaine', 6], ['tomato', 8], ['lime', 4], ['cilantro', 3], ['beef', 6], ['chicken', 8], ['rolls', 30], ['butter', 2], ['oil', 3]], { at: '14:05', deliverInDays: 2, time: { kind: 'exact', at: '09:30' }, requests: [['Hass avocados, ripe', 2], ['Edible flowers', 1]] }),
      ],
    },
  }
}

// The worst realistic data (break-ui): long Spanish names, long units, no price, names in a
// distributor's own capitals,
// a huge price and quantity, look-alike products, many locations, a long location name.
const worstCategories = [
  ...categories,
  { id: 'cleaning', name: { en: 'Disposables, cleaning and kitchen supplies', es: 'Desechables, limpieza y artículos de cocina' } },
]

const worstProducts: Product[] = [
  product('w-chicken', 'Chicken breast, boneless and skinless, marinated with lemon and herbs', 'Pechuga de pollo deshuesada y sin piel, marinada con limón y hierbas', 'Case · 4 bags of 10 lb', 'Caja · 4 bolsas de 10 lb', 'meat', 1234567),
  product('w-queso', 'Fresh white cheese', 'Queso blanco fresco tipo latinoamericano para freír', 'Wheel · about 2.5 lb, priced by the pound', 'Rueda · aprox. 2,5 lb, precio por libra', 'dairy', null),
  product('w-milk', 'Whole milk', 'Leche entera', 'Gallon', 'Galón', 'dairy', 419),
  product('w-milk-half', 'Whole milk', 'Leche entera', 'Half gallon', 'Medio galón', 'dairy', 245),
  product('w-cups', 'Disposable cups 12 oz', 'Vasos desechables de 12 oz', 'Case · 1000 ct', 'Caja · 1000 u', 'cleaning', 6499),
  product('w-ice', 'Ice', 'Hielo', 'Bag', 'Bolsa', 'dry', 1),
  // As a distributor's own catalog writes them: capitals, abbreviations, long unbroken words.
  product('w-apple', 'APPLE GRANNY SMITH X FNCY 113 CT', 'APPLE GRANNY SMITH X FNCY 113 CT', '40 LB CASE', '40 LB CASE', 'produce', 4800),
  product('w-apple-red', 'APPLE RED FANCY 125CT', 'APPLE RED FANCY 125CT', '40 LB CASE', '40 LB CASE', 'produce', 4200),
  product('w-arugula', 'ARUGULA BABY', 'ARUGULA BABY', '2/1.5LB CASE', '2/1.5LB CASE', 'produce', 1598),
  product('w-tortilla', 'TORTILLAS FLOUR 12IN PRESSED HEAT-PRESSED RESTAURANT-STYLE', 'TORTILLAS FLOUR 12IN PRESSED HEAT-PRESSED RESTAURANT-STYLE', '12/12CT CASE', '12/12CT CASE', 'bakery', 3275),
  ...products.slice(0, 6).map((item) => ({ ...item, id: `w-${item.id}` })),
].map((item) => {
  // A link that no longer works, a very wide picture, a very tall one, and none at all.
  if (item.id === 'w-chicken') return { ...item, photo: '/prototype-photo-that-was-deleted.jpg' }
  if (item.id === 'w-queso') return { ...item, photo: photo('#f6f3ea', '#efe6cc', 800, 120) }
  if (item.id === 'w-cups') return { ...item, photo: photo('#eef2f6', '#c9d3de', 120, 800) }
  if (item.id === 'w-ice') return { ...item, photo: undefined }
  // The longest a description may be, near enough (500 characters).
  if (item.id === 'w-tortilla') return { ...item, description: { en: 'Pressed flour tortillas, 12 inch, restaurant style. Twelve packs of twelve, sealed, keep refrigerated after opening. Warm on a dry griddle 20 seconds a side. Made without lard. Shelf life 45 days unopened; see the date on each pack. Allergens: wheat. Made in a facility that also handles soy and milk. Substitutes when short: 10 inch tortillas at the same price per tortilla, unless you ask us not to.', es: 'Tortillas de harina prensadas, de 12 pulgadas, estilo restaurante. Doce paquetes de doce, sellados; refrigerar después de abrir. Calentar en plancha seca 20 segundos por lado. Sin manteca. Duran 45 días cerradas; vea la fecha en cada paquete. Alérgenos: trigo. Hechas en una planta que también usa soya y leche. Si faltan: tortillas de 10 pulgadas al mismo precio por tortilla, salvo que nos pida que no.' } }
  return item
})

const worstLocations: OfficeLocation[] = [
  { id: 'worst-1', name: 'Pediatric wing cafeteria, third floor east, by the elevators', clientName: 'The hospital group of South Florida medical centers', phone: '+13055550199', email: 'pediatric.wing.cafeteria.third.floor@southfloridamedicalcenters.example.com' },
  { id: 'worst-2', name: 'Main kitchen', clientName: 'The hospital group' },
  { id: 'worst-3', name: 'Emergency department pantry', clientName: 'The hospital group' },
  { id: 'worst-4', name: 'Café', clientName: 'The hospital group' },
  { id: 'worst-5', name: 'Night shift kitchen (building C)', clientName: 'The hospital group' },
]

// A very long name and email, no phone of their own; most locations have no phone either.
const worstChef: OrderPerson = {
  name: 'María Fernanda de los Ángeles Rodríguez-Villanueva',
  email: 'maria.fernanda.rodriguez-villanueva@southfloridamedicalcenters.example.com',
}

// As long as the note may be, with line breaks and a link that has nowhere to break.
const worstNote = `${'Entregar por la puerta de servicio del ala este, al lado del muelle de carga, y preguntar por la persona encargada de la recepción de mercancía. '.repeat(2)}
Si no hay queso blanco fresco, se acepta mozzarella, pero no queso rallado.

https://southfloridamedicalcenters.example.com/recepcion/instrucciones-de-entrega-ala-este-muelle-de-carga-numero-3`

function worst(today: IsoDate): Dataset {
  return {
    locations: worstLocations,
    officeLocations: worstLocations,
    chef: worstChef,
    deliveryWeekdays: [1, 3, 5],
    deliveryTimes: longTimes,
    catalog: { categories: worstCategories, products: worstProducts },
    history: Object.fromEntries(
      // Each location's orders get their own numbers, as real order numbers are unique.
      worstLocations.map((location, index) => [
        location.id,
        [
          pastOrder(`100045${index}`, location.id, worstChef, today, 2, 'sent', [['w-chicken', 9999], ['w-queso', 2], ['w-milk', 1250]], worstProducts, { note: worstNote }),
          pastOrder(`100044${index}`, location.id, worstChef, today, 4, 'delivered', [['w-ice', 1]], worstProducts),
          pastOrder(`100031${index}`, location.id, worstChef, today, 9, 'delivered', [['w-milk-half', 1], ['w-cups', 1], ...products.slice(0, 6).map((item): [string, number] => [`w-${item.id}`, 3])], worstProducts),
        ],
      ]),
    ),
  }
}

// A new location: nothing ordered yet, so the first screen is the catalog.
function fresh(): Dataset {
  return {
    locations: [{ id: 'new-1', name: 'Rehabilitation center kitchen', clientName: 'The hospital group' }],
    officeLocations: [{ id: 'new-1', name: 'Rehabilitation center kitchen', clientName: 'The hospital group' }],
    chef: { name: 'Ana Ruiz', email: 'ana.ruiz@example.com' },
    deliveryWeekdays: everyDay,
    deliveryTimes: noDeliveryTimes,
    catalog: { categories, products },
    history: { 'new-1': [] },
  }
}

// One of everything: one location, one past order of one product.
function one(today: IsoDate): Dataset {
  return {
    locations: [{ id: 'one-1', name: 'Main kitchen', clientName: 'The hospital group' }],
    officeLocations: [{ id: 'one-1', name: 'Main kitchen', clientName: 'The hospital group', phone: '+13055550100' }],
    chef: maria,
    deliveryWeekdays: everyDay,
    deliveryTimes: onlyExact,
    catalog: { categories, products },
    history: { 'one-1': [pastOrder('1001', 'one-1', maria, today, 2, 'confirmed', [['milk', 1]], products)] },
  }
}

/** The data set, with its order history counted back from today. */
export function buildDataset(id: DatasetId, today: IsoDate): Dataset {
  if (id === 'demo') return demo(today)
  if (id === 'worst') return worst(today)
  if (id === 'one') return one(today)
  return fresh()
}
