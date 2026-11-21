/**
 * The columns of the order list, shared by the column header and every row so
 * they always line up. The layout lives in `assets/main.css` (`.olist-grid`)
 * because it depends on the text size setting as well as the screen width:
 * phone: product, last, quantity (unit and price under the name); from 640 px
 * the price gets its column; from 768 px the unit does, unless the text is large.
 * With large text on a phone the name takes its own line above the controls.
 * The olist- prefix keeps these names clear of Tailwind's own classes (order-last is one).
 */
export const rowGrid = 'olist-grid'
