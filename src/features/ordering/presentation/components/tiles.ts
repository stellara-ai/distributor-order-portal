/**
 * The delivery day and time tiles on Review. On a phone the chosen one is filled in the main color. On a desk
 * (owner, 2026-12-12) it is a soft tint with a thin border and a small check (ChosenCheck), and the others are quiet
 * outlines on the page, so the choice reads without shouting beside the order.
 */
export const chosenTile = 'border-brand bg-brand text-on-brand desk:border-brand-text desk:bg-brand-tint desk:text-brand-text'
export const otherTile =
  'border-key-edge bg-key text-ink active:bg-tap desk:border-line-strong desk:bg-ground desk:transition-colors desk:duration-150 desk:hover:bg-well'
