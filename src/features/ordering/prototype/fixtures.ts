/**
 * Invented data for the ordering prototype. No name, product, price or person
 * here belongs to a real business or client. Never imported outside `prototype/`.
 */

import type { Cents } from '@core/money'
import type { Weekday } from '@core/ordering'

import type { Catalog, Location, OrderStatus, PastOrder, Product, UsualLine } from '../model'

export type DatasetId = 'demo' | 'worst' | 'new' | 'one'
export const datasetIds: readonly DatasetId[] = ['demo', 'worst', 'new', 'one']

export interface Dataset {
  locations: Location[]
  deliveryWeekdays: Weekday[]
  catalog: Catalog
  usual: Record<string, UsualLine[]>
  history: Record<string, PastOrder[]>
}

const everyDay: Weekday[] = [0, 1, 2, 3, 4, 5, 6]

function product(id: string, en: string, es: string, unitEn: string, unitEs: string, categoryId: string, unitPrice: Cents | null): Product {
  return { id, name: { en, es }, unit: { en: unitEn, es: unitEs }, categoryId, unitPrice }
}


/**
 * Stand-ins for photos a business would upload: a flat tile in the food's colour,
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
].map((item) => (photos[item.id] ? { ...item, photo: photos[item.id] } : item))

const demoUsual: UsualLine[] = [
  ['romaine', 3], ['onion', 2], ['tomato', 4], ['cilantro', 1], ['lime', 2], ['potato', 2], ['pepper', 1],
  ['milk', 30], ['eggs', 2], ['mozzarella', 6], ['yogurt', 12],
  ['cuban', 35], ['rolls', 8], ['tortilla', 10],
  ['chicken', 3], ['beef', 2], ['turkey', 6],
  ['rice', 1], ['beans', 4], ['oil', 1], ['coffee', 2],
].map(([productId, last]) => ({ productId: productId as string, lastQuantity: (last as number) * 1000 }))

function pastOrder(
  reference: string,
  locationId: string,
  sentAt: string,
  deliveryDate: string,
  status: OrderStatus,
  lines: [string, number][],
  catalog: Product[],
): PastOrder {
  return {
    reference,
    locationId,
    sentAt,
    deliveryDate,
    status,
    note: '',
    requests: [],
    lines: lines.map(([productId, quantity]) => {
      const found = catalog.find((item) => item.id === productId)
      if (!found) throw new Error(`Prototype data names a product that does not exist: ${productId}`)
      return { productId, name: found.name, unit: found.unit, unitPrice: found.unitPrice, quantity: quantity * 1000 }
    }),
  }
}

function demoHistory(locationId: string): PastOrder[] {
  return [
    pastOrder('1043', locationId, '2026-11-17T14:12:00Z', '2026-11-18', 'sent', [['romaine', 3], ['onion', 2], ['milk', 30], ['cuban', 35], ['chicken', 3]], products),
    pastOrder('1031', locationId, '2026-11-14T13:40:00Z', '2026-11-15', 'confirmed', [['tomato', 4], ['eggs', 2], ['rolls', 8], ['rice', 1], ['beans', 4]], products),
    pastOrder('1019', locationId, '2026-11-11T15:05:00Z', '2026-11-12', 'delivered', [['romaine', 2], ['milk', 24], ['mozzarella', 6], ['beef', 2], ['oil', 1], ['coffee', 2]], products),
  ]
}

const demoLocations: Location[] = [
  { id: 'demo-main', name: 'Main kitchen', clientName: 'The hospital group' },
  { id: 'demo-cafe', name: 'Staff cafeteria', clientName: 'The hospital group' },
]

const demo: Dataset = {
  locations: demoLocations,
  deliveryWeekdays: everyDay,
  catalog: { categories, products },
  usual: { 'demo-main': demoUsual, 'demo-cafe': demoUsual.slice(0, 9) },
  history: { 'demo-main': demoHistory('demo-main'), 'demo-cafe': demoHistory('demo-cafe').slice(0, 1) },
}

// The worst realistic data (break-ui): long Spanish names, long units, no price,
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
  ...products.slice(0, 6).map((item) => ({ ...item, id: `w-${item.id}` })),
].map((item) => {
  // A link that no longer works, a very wide picture, a very tall one, and none at all.
  if (item.id === 'w-chicken') return { ...item, photo: '/prototype-photo-that-was-deleted.jpg' }
  if (item.id === 'w-queso') return { ...item, photo: photo('#f6f3ea', '#efe6cc', 800, 120) }
  if (item.id === 'w-cups') return { ...item, photo: photo('#eef2f6', '#c9d3de', 120, 800) }
  if (item.id === 'w-ice') return { ...item, photo: undefined }
  return item
})

const worstUsual: UsualLine[] = [
  { productId: 'w-chicken', lastQuantity: 9999000 },
  { productId: 'w-queso', lastQuantity: 2000 },
  { productId: 'w-milk', lastQuantity: 1250000 },
  { productId: 'w-milk-half', lastQuantity: 1000 },
  { productId: 'w-cups', lastQuantity: 1000 },
  { productId: 'w-ice', lastQuantity: 0 },
  ...products.slice(0, 6).map((item) => ({ productId: `w-${item.id}`, lastQuantity: 3000 })),
]

const worstLocations: Location[] = [
  { id: 'worst-1', name: 'Pediatric wing cafeteria, third floor east, by the elevators', clientName: 'The hospital group of South Florida medical centers' },
  { id: 'worst-2', name: 'Main kitchen', clientName: 'The hospital group' },
  { id: 'worst-3', name: 'Emergency department pantry', clientName: 'The hospital group' },
  { id: 'worst-4', name: 'Café', clientName: 'The hospital group' },
  { id: 'worst-5', name: 'Night shift kitchen (building C)', clientName: 'The hospital group' },
]

const worst: Dataset = {
  locations: worstLocations,
  deliveryWeekdays: [1, 3, 5],
  catalog: { categories: worstCategories, products: worstProducts },
  usual: Object.fromEntries(worstLocations.map((location) => [location.id, worstUsual])),
  history: Object.fromEntries(
    worstLocations.map((location) => [
      location.id,
      [
        pastOrder('100045', location.id, '2026-11-18T23:58:00Z', '2026-11-20', 'sent', [['w-chicken', 9999], ['w-queso', 2], ['w-milk', 1250]], worstProducts),
        pastOrder('100044', location.id, '2026-11-16T09:00:00Z', '2026-11-18', 'delivered', [['w-ice', 1]], worstProducts),
      ],
    ]),
  ),
}

// A new location: nothing ordered yet, so the first screen is the catalog.
const fresh: Dataset = {
  locations: [{ id: 'new-1', name: 'Rehabilitation center kitchen', clientName: 'The hospital group' }],
  deliveryWeekdays: everyDay,
  catalog: { categories, products },
  usual: { 'new-1': [] },
  history: { 'new-1': [] },
}

// One of everything: one location, one usual product, one past order.
const one: Dataset = {
  locations: [{ id: 'one-1', name: 'Main kitchen', clientName: 'The hospital group' }],
  deliveryWeekdays: everyDay,
  catalog: { categories, products },
  usual: { 'one-1': [{ productId: 'milk', lastQuantity: 1000 }] },
  history: { 'one-1': [pastOrder('1001', 'one-1', '2026-11-18T12:00:00Z', '2026-11-19', 'confirmed', [['milk', 1]], products)] },
}

export const datasets: Record<DatasetId, Dataset> = { demo, worst, new: fresh, one }
