/**
 * The columns of the order list, shared by the column header and every row so
 * they always line up. The layout lives in `assets/main.css` (`.olist-grid`)
 * because it depends on the text size setting as well as the screen width:
 * phone: two lines, the product (unit and price under its name) across the
 * whole width, then the controls; from 640 px one line with the price in its
 * column; where the list is wide enough, the unit too, unless the text is large.
 * The olist- prefix keeps these names clear of Tailwind's own classes (order-last is one).
 */
export const rowGrid = 'olist-grid'
