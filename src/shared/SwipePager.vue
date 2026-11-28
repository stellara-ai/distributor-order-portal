<script setup lang="ts" generic="T">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'

/**
 * Items shown one at a time, swiped between as pages turn: the next one comes in beside the one
 * under the finger, and a flick carries on at the finger's speed. The phone itself does the turning
 * (the browser's own scrolling, snapped a page at a time), so a turn stays smooth however busy the
 * page is. Left for the next, right for the one before. Every item has its page, so a turn never
 * lays the pages out again. The parent hears of a turn once it has come to rest, so nothing it does
 * for the new page is done while pages move: the pages two either side of where the last turn came
 * to rest are drawn ahead (so even a quick second turn lands on a drawn page), and the drawing moves
 * on once a turn has come to rest. A page not drawn keeps a sliver of height, since the browser
 * scrolls only as far as pages with height reach. When it goes round, the pages are placed so the one at rest has
 * pages on both sides. Each page is its own layer. The pages beside cannot be focused, pressed or
 * read aloud (inert).
 *
 * A swipe never starts near a screen edge (the phone's own back gesture), on a field, on anything
 * that scrolls sideways, or on what is marked `data-no-swipe`; scrolling up and down always wins.
 */
const props = defineProps<{
  items: readonly T[]
  keyOf: (item: T) => string
  /** The key of the one on screen. */
  current: string
  /** Past the last comes the first again, and before the first the last. */
  circular?: boolean
}>()
const emit = defineEmits<{ change: [key: string] }>()
defineSlots<{ default(props: { item: T; active: boolean }): unknown }>()

const EDGE_PX = 24
/** A press that moved this far was a swipe, not a tap. */
const TAP_SLOP_PX = 10
/** Where the browser cannot say a scroll has ended: this long without scrolling, and no finger down. */
const QUIET_MS = 120
const blocked = 'input, textarea, select, [contenteditable], [data-no-swipe], .overflow-x-auto, .overflow-x-scroll'

const currentIndex = computed(() => props.items.findIndex((item) => props.keyOf(item) === props.current))

/** Where the last turn came to rest: drawing and sizing follow it, never a turn in motion. */
const rested = ref(Math.max(0, currentIndex.value))
/** A finger came down where a swipe may not start: the pages stay put until it lifts. */
const held = ref(false)

/** Drawn: two pages either side of where turns rest, round the ends when circular; and the one on screen, always. */
function near(index: number): boolean {
  if (index === currentIndex.value) return true
  const count = props.items.length
  const apart = Math.abs(index - rested.value)
  return apart <= 2 || (props.circular === true && count - apart <= 2)
}

/** Going round needs a page on each side of the one at rest. */
const round = computed(() => props.circular === true && props.items.length >= 3)
const middle = computed(() => Math.floor(props.items.length / 2))
/** Where a page sits in the row: in list order, or, going round, with the one at rest in the middle. */
function placeOf(index: number): number {
  const count = props.items.length
  return round.value ? (index - rested.value + middle.value + count) % count : index
}
function indexAt(place: number): number {
  const count = props.items.length
  return round.value ? (place - middle.value + rested.value + count) % count : place
}

const viewport = useTemplateRef<HTMLElement>('viewport')
const pageWidth = () => viewport.value?.clientWidth ?? 0

/** Straight to a page, with no motion. */
function pin(index: number) {
  viewport.value?.scrollTo?.({ left: placeOf(index) * pageWidth(), behavior: 'instant' })
}

/** Where the finger went down, so a swipe is never also a tap on what it started on. */
let pressedAt: { x: number; y: number } | undefined
function pressed(event: PointerEvent) {
  pressedAt = { x: event.clientX, y: event.clientY }
}
function tapped(event: MouseEvent) {
  const start = pressedAt
  pressedAt = undefined
  if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP_PX) {
    event.stopPropagation()
    event.preventDefault()
  }
}

const endsByItself = typeof window !== 'undefined' && 'onscrollend' in window
let touching = false
let moving = false
let quiet: ReturnType<typeof setTimeout> | undefined

function touched(event: TouchEvent) {
  touching = true
  const x = event.touches[0]?.clientX
  const edge = x !== undefined && (x < EDGE_PX || x > window.innerWidth - EDGE_PX)
  if (!moving && (edge || (event.target as Element | null)?.closest(blocked))) held.value = true
}
function lifted() {
  touching = false
  held.value = false
  if (!endsByItself && moving) waitForQuiet()
}
function waitForQuiet() {
  clearTimeout(quiet)
  quiet = setTimeout(settled, QUIET_MS)
}
function scrolled() {
  moving = true
  if (!endsByItself) waitForQuiet()
}

/** A turn came to rest: drawing moves on, the row is set round the new page, and the parent hears of it. */
function settled() {
  const element = viewport.value
  const width = pageWidth()
  if (!element || width === 0 || touching) return
  moving = false
  const place = Math.min(Math.max(Math.round(element.scrollLeft / width), 0), props.items.length - 1)
  const landing = indexAt(place)
  if (landing !== rested.value) {
    // What was pressed on the page being left lets go of the focus, which that page can no longer hold.
    const focused = document.activeElement
    if (focused instanceof HTMLElement && element.contains(focused)) focused.blur()
    rested.value = landing
    void nextTick(() => pin(landing))
  }
  const item = props.items[landing]
  if (item !== undefined && props.keyOf(item) !== props.current) emit('change', props.keyOf(item))
}

/** The next or the one before, turned as a swipe would turn it. */
function turn(by: 1 | -1) {
  const element = viewport.value
  const place = placeOf(rested.value) + by
  if (!element || place < 0 || place >= props.items.length) return
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  element.scrollTo({ left: place * pageWidth(), behavior: still ? 'instant' : 'smooth' })
}

// The list changed (an order invoiced, a new one in): the pages are laid out again on the one on screen.
watch(
  () => props.items.map(props.keyOf).join('|'),
  async () => {
    rested.value = Math.max(0, currentIndex.value)
    await nextTick()
    pin(rested.value)
  },
)
// The one on screen chosen from outside (after Invoice): straight to it.
watch(currentIndex, async (index) => {
  if (index >= 0 && index !== rested.value) {
    rested.value = index
    await nextTick()
    pin(index)
  }
})

/** Each page's last width, so only a change of width lays them out again. */
let lastWidth = 0
const resized = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
  const width = pageWidth()
  if (Math.abs(width - lastWidth) > 0.5) pin(rested.value)
  lastWidth = width
})
onMounted(() => {
  // Opens on the one on screen, so it never shows the first one first.
  pin(rested.value)
  lastWidth = pageWidth()
  if (viewport.value) {
    resized?.observe(viewport.value)
    if (endsByItself) viewport.value.addEventListener('scrollend', settled)
  }
})
onBeforeUnmount(() => {
  clearTimeout(quiet)
  resized?.disconnect()
  viewport.value?.removeEventListener('scrollend', settled)
})

defineExpose({
  next: () => turn(1),
  previous: () => turn(-1),
})
</script>

<template>
  <div
    ref="viewport"
    class="snap-x snap-mandatory overscroll-x-contain overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    :class="held ? '[overflow-x:hidden]' : '[overflow-x:auto]'"
    @pointerdown.capture="pressed"
    @click.capture="tapped"
    @touchstart.capture="touched"
    @touchend.capture="lifted"
    @touchcancel.capture="lifted"
    @scroll.passive="scrolled"
  >
    <div class="flex items-start">
      <div
        v-for="(item, index) in items"
        :key="keyOf(item)"
        class="min-h-px min-w-0 shrink-0 grow-0 basis-full snap-center snap-always px-1 [transform:translate3d(0,0,0)]"
        :class="index === rested ? '' : 'max-h-dvh overflow-hidden'"
        :style="round ? { order: placeOf(index) } : undefined"
        :inert="index !== currentIndex"
      >
        <slot v-if="near(index)" :item="item" :active="index === currentIndex" />
      </div>
    </div>
  </div>
</template>
