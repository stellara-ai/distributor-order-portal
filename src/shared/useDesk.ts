import { readonly, ref, type Ref } from 'vue'

/**
 * Whether the app is wide enough for the desk layout (two panes, the order table),
 * measured as the stylesheet's `desk` variant measures it: 62.5rem of app width, in
 * the chosen text size. With larger text the desk starts later (about 1000 points at
 * standard, 1125 at Large, 1250 at Largest), so a screen laid out differently in
 * code and in its styles always agrees. Keep `DESK_REM` in step with `main.css`.
 */
const DESK_REM = 62.5

const desk = ref(false)
let watching = false
let measureFrame: number | undefined

function measure() {
  const app = document.getElementById('app')
  const width = app?.clientWidth ?? globalThis.innerWidth
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  desk.value = width >= DESK_REM * rem
}

// ResizeObserver callbacks run during layout. Measuring on the next frame avoids
// feeding synchronous root-style changes back into the same observer cycle.
function scheduleMeasure() {
  if (measureFrame !== undefined) return
  measureFrame = requestAnimationFrame(() => {
    measureFrame = undefined
    measure()
  })
}

// One set of observers for the whole app: the app's width, and the text size on the root.
function watch() {
  if (watching || typeof document === 'undefined') return
  watching = true
  measure()
  const app = document.getElementById('app')
  if (app && typeof ResizeObserver !== 'undefined') new ResizeObserver(scheduleMeasure).observe(app)
  else globalThis.addEventListener('resize', scheduleMeasure)
  new MutationObserver(scheduleMeasure).observe(document.documentElement, { attributes: true, attributeFilter: ['data-text-size', 'style'] })
}

export function useDesk(): Readonly<Ref<boolean>> {
  watch()
  return readonly(desk)
}
