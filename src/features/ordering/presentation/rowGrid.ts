/**
 * The columns of the order list, shared by the column header and every row so
 * they always line up. Phone: product, last, quantity (price and unit sit under
 * the name). From 640 px the price gets its column; from 768 px the unit does.
 * The quantity column is the same width at every size, so the eye runs straight down it.
 */
export const rowGrid =
  'grid items-center gap-x-2 grid-cols-[minmax(0,1fr)_3rem_9rem] sm:grid-cols-[minmax(0,1fr)_5.5rem_3rem_9rem] md:grid-cols-[minmax(0,1fr)_9rem_5.5rem_3.5rem_9rem]'
