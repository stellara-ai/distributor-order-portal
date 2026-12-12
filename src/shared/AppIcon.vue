<script setup lang="ts">
/**
 * The app's icons: one stroke weight, drawn on a 24-point grid. Decorative by
 * default; the control around an icon carries the label for screen readers.
 */
export type IconName =
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'search'
  | 'history'
  | 'scroll-text'
  | 'wheat'
  | 'minus'
  | 'plus'
  | 'backspace'
  | 'check'
  | 'offline'
  | 'alert'
  | 'close'
  | 'circle-x'
  | 'bolt'
  | 'alarm-check'
  | 'grid'
  | 'note'
  | 'repeat'
  | 'settings'
  | 'store'
  | 'arrow-up'
  | 'arrow-down'
  | 'phone'
  | 'mail'
  | 'copy'
  | 'lock'
  | 'calendar'
  | 'calendar-days'
  | 'clock'
  | 'alarm'
  | 'alarmCheck'
  | 'edit'
  | 'cart'
  | 'more'
  | 'receipt'
  | 'signature'
  | 'file-text'
  | 'info'
  | 'pen-line'
  | 'tag'
  | 'chat'
  | 'inbox'
  | 'truck'
  | 'send'
  | 'printer'
  | 'trash'
  | 'box'
  | 'pin'
  | 'grip'
  | 'download'
  | 'share'
  | 'bell'
  | 'bell-off'
  | 'person'
  | 'people'
  | 'eye'
  | 'filter'
  | 'star'
  | 'bookmark'
  | 'layers'
  | 'cash'
  | 'receipt-refund'
  | 'list'
  | 'image'
  | 'crate'
  | 'crate-empty'
  | 'groceries'
  | 'orders'

/** `filled`: the shape filled in, for something on (a starred order). */
defineProps<{ name: IconName; size?: number; filled?: boolean }>()

// Our own icons (owner, 2026-12-12): Lucide for what every app does, these for what defines this one. Drawn on
// Lucide's grid and rules, overlaps left open (never covered by a fill), so they sit with the rest in any theme.
/**
 * The order being prepared (owner, 2026-12-12): a produce crate, its two slats and the posts between them, the same
 * with or without what is in it, so the icon never moves from one to the other. A croissant, an apple and a carrot
 * fill it; the larger product placeholder (ProduceCrate) is its own drawing, made for its size.
 */
const crate = ['M4 11.5h16a1 1 0 0 1 1 1v1.25a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V12.5a1 1 0 0 1 1-1z', 'M4 17.75h16a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-1.25a1 1 0 0 1 1-1z', 'M6 14.75v3', 'M18 14.75v3']
const groceries = [
  'M3 11.5a2.5 5 0 0 1 5 0',
  'M5.5 6.5v5',
  'M12.75 7c-1-.8-2.6-.4-2.6 1.8 0 1 .4 1.9.9 2.7',
  'M12.75 7c1-.8 2.6-.4 2.6 1.8 0 1-.4 1.9-.9 2.7',
  'M12.75 7c0-1.3.6-2.3 1.8-2.8',
  'M18 11.5l.8-4.6a1.2 1.2 0 0 1 2.3.5l-.3 4.1',
  'M19.9 6V3',
  'M19.5 5.8l-1.2-1.2',
]

const paths: Record<IconName, string[]> = {
  crate: [...groceries, ...crate],
  'crate-empty': crate,
  /** The products, loose (owner, 2026-12-12): an apple behind a croissant, its outline stopping short of it. */
  groceries: [
    'M8.5 6.2C7 5.2 3 5.4 3 10c0 2.5 1.3 4.5 3 5.5',
    'M8.5 6.2c1.5-1 5.4-.9 5.6 3.2',
    'M8.5 6.2c0-1.6.7-2.8 2.1-3.4',
    'M8.2 5.2C7.4 3.3 5.6 2.4 3.8 2.8c.3 1.8 2 2.9 4.4 2.4',
    'M7.2 20.3C6.6 15.3 10 11 14.3 11c4 0 7.4 3 7.2 6.8-.1.8-.9 1.1-1.6.6-1.6-1.2-3.5-1.8-5.6-1.8-2.6 0-4.7 1.2-6 3.3-.3.5-.8.6-.9.4z',
    'M10.5 13l1.2 4.1',
    'M17.8 11.7l-.5 4.3',
  ],
  /** Your orders, past and to come (owner, 2026-12-12): Lucide's ClipboardClock with two lines written on it. */
  orders: ['M16 4h2a2 2 0 0 1 2 2v4.5', 'M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4.5', 'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z', 'M8 10h7', 'M8 14h3', 'M17 12a5 5 0 1 0 0 10 5 5 0 0 0 0-10z', 'M17 14.5V17l1.8 1.1'],
  'chevron-down': ['M6 9l6 6 6-6'],
  lock: ['M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z', 'M7 11V7a5 5 0 0 1 10 0v4'],
  'chevron-left': ['M15 6l-6 6 6 6'],
  'chevron-right': ['M9 6l6 6-6 6'],
  search: ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.5 15.5L20 20'],
  wheat: ['M2 22 16 8', 'M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z', 'M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z', 'M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z', 'M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z', 'M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z', 'M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z', 'M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z'],
  'scroll-text': ['M15 12h-5', 'M15 8h-5', 'M19 17V5a2 2 0 0 0-2-2H4', 'M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3'],
  history: ['M4 12a8 8 0 1 0 2.4-5.7', 'M4 4v4h4', 'M12 8v4.5l3 1.8'],
  minus: ['M5 12h14'],
  plus: ['M12 5v14', 'M5 12h14'],
  backspace: ['M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z', 'M12 9.5l5 5', 'M17 9.5l-5 5'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  'receipt-refund': ['M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-3-2-2 2-2-2-2 2-2-2-3 2', 'M15 14v-2a2 2 0 0 0-2-2H9l2-2', 'M11 12l-2-2'],
  cash: ['M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z', 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M6 12h.01', 'M18 12h.01'],
  offline: ['M3 3l18 18', 'M8.5 16.5a5 5 0 0 1 7 0', 'M5 12.9a10 10 0 0 1 4.2-2.4', 'M19 12.9a10 10 0 0 0-2.5-1.7', 'M2 9a15 15 0 0 1 4.4-2.8', 'M12 20h.01'],
  alert: ['M12 4l9 16H3z', 'M12 10v4', 'M12 17h.01'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  // Cancel or void: a circle round the X, so it never reads as closing a screen.
  'circle-x': ['M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0', 'M15 9l-6 6', 'M9 9l6 6'],
  bookmark: ['M19 21l-7-4.5L5 21V3h14z'],
  /** Lucide's Layers: all saved orders. */
  layers: ['M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z', 'M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12', 'M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17'],
  bolt: ['M13 3v7h6l-8 11v-7H5l8-11'],
  // Actions: the order's tools, as the tiles of the sheet it opens.
  // Lucide's Grid2X2: the Action Center.
  /** Lucide's LayoutGrid: four rounded squares, the Actions button (owner, 2026-12-06). */
  grid: ['M4 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z', 'M15 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z', 'M15 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z', 'M4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z'],
  note: ['M5 4h14v12l-4 4H5z', 'M15 20v-4h4', 'M8 9h8', 'M8 13h5'],
  'arrow-up': ['M12 19V5', 'M6 11l6-6 6 6'],
  'arrow-down': ['M12 5v14', 'M6 13l6 6 6-6'],
  person: ['M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M4.5 20a7.5 7.5 0 0 1 15 0'],
  eye: ['M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  people: ['M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', 'M2.5 19.5a6.5 6.5 0 0 1 13 0', 'M15.5 4.8a3.5 3.5 0 0 1 0 6.4', 'M18 13.6a6.5 6.5 0 0 1 3.5 5.9'],
  filter: ['M4 6.5h16', 'M7 12h10', 'M10 17.5h4'],
  phone: ['M6 3.5h3l1.8 4.5-2.3 1.4a11 11 0 0 0 6.1 6.1l1.4-2.3 4.5 1.8v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5.5a2 2 0 0 1 2-2z'],
  mail: ['M4 6h16v12H4z', 'M4 7l8 6 8-6'],
  copy: ['M9 9h10v10H9z', 'M5 15V5h10'],
  calendar: ['M5 6h14v14H5z', 'M5 10.5h14', 'M9 3.5V7', 'M15 3.5V7'],
  // Lucide calendar-days (owner, 2026-12-12).
  'calendar-days': ['M8 2v4', 'M16 2v4', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'M3 10h18', 'M8 14h.01', 'M12 14h.01', 'M16 14h.01', 'M8 18h.01', 'M12 18h.01', 'M16 18h.01'],
  clock: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M12 8v4.5l3 1.8'],
  alarm: ['M12 5.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z', 'M12 9.5v3.5l2.2 1.5', 'M3.5 6l3-2.5', 'M20.5 6l-3-2.5', 'M6.5 18.5 5 20.5', 'M17.5 18.5l1.5 2'],
  'alarm-check': ['M12 6a7.25 7.25 0 1 0 0 14.5A7.25 7.25 0 0 0 12 6z', 'M4.5 6.5 7 4', 'M19.5 6.5 17 4', 'M9.25 13.4l1.9 1.85 3.6-3.6'],
  alarmCheck: ['M12 5.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z', 'M9 13l2 2 4-4', 'M3.5 6l3-2.5', 'M20.5 6l-3-2.5', 'M6.5 18.5 5 20.5', 'M17.5 18.5l1.5 2'],
  edit: ['M5 19l1-4L16 5l3 3L9 18z', 'M13.5 7.5l3 3'],
  tag: ['M4 4h7l9 9-7 7-9-9z', 'M8 8h.01'],
  chat: ['M4 5h16v11h-8l-4 4v-4H4z'],
  inbox: ['M4 13l2.5-8h11L20 13v6H4z', 'M4 13h5l1 3h4l1-3h5'],
  /** Lucide's BellOff: turning reminders off. */
  'bell-off': ['M10.268 21a2 2 0 0 0 3.464 0', 'M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742', 'm2 2 20 20', 'M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05'],
  bell: ['M6 9a6 6 0 0 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9z', 'M10 20.5a2.2 2.2 0 0 0 4 0'],
  truck: ['M2.5 5.5h11v11h-11z', 'M13.5 9.5h4l4 3.5v3.5h-8', 'M7 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M17.5 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  send: ['M20 4L4 11l6 3 3 6z', 'M20 4L10 14'],
  printer: ['M7 8V3.5h10V8', 'M7 17H4V8h16v9h-3', 'M7 13.5h10v7H7z'],
  box: ['M4 8l8-4 8 4v8l-8 4-8-4z', 'M4 8l8 4 8-4', 'M12 12v8'],
  // Lucide's List and Image: products as rows, or as pictures.
  list: ['M3 6h.01', 'M3 12h.01', 'M3 18h.01', 'M8 6h13', 'M8 12h13', 'M8 18h13'],
  image: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M11 9a2 2 0 1 1-4 0a2 2 0 0 1 4 0', 'M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21'],
  download: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 19.5h14'],
  share: ['M12 15V3.5', 'M8 7.5l4-4 4 4', 'M8 11H6v9h12v-9h-2'],
  grip: ['M5 8h14', 'M5 12h14', 'M5 16h14'],
  pin: ['M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z', 'M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'],
  receipt: [
    'M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z',
    'M14 8H8',
    'M16 12H8',
    'M13 16H8',
  ],
  info: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', 'M12 16v-4', 'M12 8h.01'],
  'file-text': ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4', 'M10 9H8', 'M16 13H8', 'M16 17H8'],
  'pen-line': ['M12 20h9', 'M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z'],
  signature: ['m21 17-2.156-1.868A.5.5 0 0 0 18 15.5v.5a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1c0-2.545-3.991-3.97-8.5-4a1 1 0 0 0 0 5c4.153 0 4.745-11.295 5.708-13.5a2.5 2.5 0 1 1 3.31 3.284', 'M3 21h18'],
  more: ['M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', 'M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0', 'M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0'],
  cart: ['M3 4.5h2.5l2 11h10l2-8H6', 'M9 19.5h.01', 'M16 19.5h.01'],
  settings: ['M10.4 5.3L10.5 2.7L13.5 2.7L13.6 5.3L15.6 6.1L17.5 4.4L19.6 6.5L17.9 8.4L18.7 10.4L21.3 10.5L21.3 13.5L18.7 13.6L17.9 15.6L19.6 17.5L17.5 19.6L15.6 17.9L13.6 18.7L13.5 21.3L10.5 21.3L10.4 18.7L8.4 17.9L6.5 19.6L4.4 17.5L6.1 15.6L5.3 13.6L2.7 13.5L2.7 10.5L5.3 10.4L6.1 8.4L4.4 6.5L6.5 4.4L8.4 6.1z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  store: ['M4 9l1.5-5h13L20 9', 'M4 9a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0A2.67 2.67 0 0 0 20 9', 'M5 11.5V20h14v-8.5', 'M10 20v-5h4v5'],
  trash: ['M4 7h16', 'M9.5 7V4.5h5V7', 'M6 7l1 12.5h10L18 7', 'M10 11v5', 'M14 11v5'],
  star: ['M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z'],
  repeat: ['M4 11V9a3 3 0 0 1 3-3h12', 'M16 3l3 3-3 3', 'M20 13v2a3 3 0 0 1-3 3H5', 'M8 21l-3-3 3-3'],
}
</script>

<template>
  <svg
    :width="size ?? 24"
    :height="size ?? 24"
    viewBox="0 0 24 24"
    :fill="filled ? 'currentColor' : 'none'"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
    class="shrink-0"
  >
    <path v-for="d in paths[name]" :key="d" :d="d" />
  </svg>
</template>
