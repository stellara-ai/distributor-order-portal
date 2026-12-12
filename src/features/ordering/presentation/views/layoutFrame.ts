/**
 * The columns of an ordering screen: the list alone; the list and the order's panel from a desk; and, on a
 * wide screen, the categories down the side as well. Written out whole so Tailwind sees each class.
 */
export function frameColumns(panel: boolean, rail: boolean): string {
  if (panel && rail) return 'desk:grid desk:grid-cols-[minmax(0,1fr)_22rem] desk:gap-8 wide:grid-cols-[13rem_minmax(0,1fr)_22rem] wider:grid-cols-[14rem_minmax(0,1fr)_24rem] wider:gap-10'
  if (panel) return 'desk:grid desk:grid-cols-[minmax(0,1fr)_22rem] desk:gap-8 wide:grid-cols-[minmax(0,1fr)_26rem] wide:gap-12'
  if (rail) return 'wide:grid wide:grid-cols-[13rem_minmax(0,1fr)] wider:grid-cols-[14rem_minmax(0,1fr)] wide:gap-8'
  return ''
}
