<script setup lang="ts" generic="T">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'

import SkeletonShapes from './SkeletonShapes.vue'

/**
 * Items shown one at a time, swiped between as pages turn: the next one comes in beside the one
 * under the finger, and a flick carries on at the finger's speed. The phone itself does the turning
 * (the browser's own scrolling, snapped a page at a time), so a turn stays smooth however busy the
 * page is. Left for the next, right for the one before. Every item has its page, so a turn never
 * lays the pages out again. The parent hears of a turn once it has come to rest, so nothing it does
 * for the new page is done while pages move. The pages two either side of the one under the finger
 * are drawn ahead as it moves, one a frame and the way it is heading first, so even quick turns one
 * after another land on drawn pages; pages up to three away stay drawn, so turning back is instant,
 * and farther ones are let go once a turn has come to rest. A page within reach but not drawn yet
 * shows grey shapes where the order will be; pages beyond reach are empty and cost nothing. A page keeps a sliver of height in any case, since the
 * browser scrolls only as far as pages with height reach. When it goes round, the pages are placed so the one at rest has
 * pages on both sides. Each page within reach is its own layer. The pages beside cannot be focused, pressed or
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
  /** The grey shapes of a page not drawn yet: an order's, unless the pages are lists. */
  placeholder?: 'detail' | 'cards'
  /** No room under each page for a card's shadow: for pages that are not cards, such as a month. */
  tight?: boolean
}>()
/** `turning`: pages are moving; whatever acts on the one on screen waits until it says false. */
/** `progress`: while pages move, where the finger is, in pages from the first (1.5 is halfway from the second to the third); not when going round. */
const emit = defineEmits<{ change: [key: string]; turning: [moving: boolean]; progress: [at: number] }>()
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

/** Drawn ahead: this far either side of the page under the finger. */
const AHEAD = 2
/** Kept drawn: this far either side of where turns rest. */
const KEPT = 3

/** How far apart two pages are, round the ends when circular. */
function apart(a: number, b: number): number {
  const distance = Math.abs(a - b)
  return props.circular === true ? Math.min(distance, props.items.length - distance) : distance
}
/** From one page to another the short way: ahead is positive. */
function offset(from: number, to: number): number {
  const count = props.items.length
  let by = to - from
  if (props.circular === true && by > count / 2) by -= count
  if (props.circular === true && by < -count / 2) by += count
  return by
}
const keysAround = (index: number, reach: number) => props.items.filter((_, at) => apart(at, index) <= reach).map(props.keyOf)

/** The pages drawn, by key, so a change in the list keeps them. */
const drawn = ref(new Set<string>())
function drawAround(index: number) {
  for (const key of keysAround(index, AHEAD)) drawn.value.add(key)
}
function letGoFar(index: number) {
  const kept = new Set(keysAround(index, KEPT))
  for (const key of [...drawn.value]) if (!kept.has(key)) drawn.value.delete(key)
}
drawAround(rested.value)

/** Drawn: what was drawn ahead or kept; and the one on screen, always. */
function near(index: number): boolean {
  if (index === currentIndex.value) return true
  const item = props.items[index]
  return item !== undefined && drawn.value.has(props.keyOf(item))
}

/**
 * Within reach of where turns rest: only these pages are their own layer and show grey shapes
 * until drawn. The rest stay empty, however long the list: a phone that kept hundreds of layers
 * would run out of memory (Safari closed the page with 212 orders, 2026-11-29).
 */
function close(index: number): boolean {
  return near(index) || apart(index, rested.value) <= KEPT
}

/** The page under the finger, and which way it was last heading. */
let heading = rested.value
let direction = 0
/** Drawing ahead while pages move: the nearest page not drawn, the way it is heading first, one a frame. */
function nextToDraw(): string | undefined {
  const due = props.items
    .map((item, at) => ({ key: props.keyOf(item), by: offset(heading, at) }))
    .filter(({ key, by }) => Math.abs(by) <= AHEAD && !drawn.value.has(key))
    .sort((a, b) => Math.abs(a.by) - Math.abs(b.by) || (b.by * direction > 0 ? 1 : 0) - (a.by * direction > 0 ? 1 : 0))
  return due[0]?.key
}
let drawing = 0
function drawSoon() {
  if (drawing === 0 && typeof requestAnimationFrame !== 'undefined') drawing = requestAnimationFrame(drawOne)
}
function drawOne() {
  drawing = 0
  const key = nextToDraw()
  if (key === undefined) return
  drawn.value.add(key)
  drawSoon()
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
/** Pages are moving: from the first scroll until a turn comes to rest. */
const moving = ref(false)
watch(moving, (now) => emit('turning', now))
let quiet: ReturnType<typeof setTimeout> | undefined
let measuring = 0
/** Once a frame while pages move: which page is under the finger now. */
function measure() {
  measuring = 0
  const element = viewport.value
  const width = pageWidth()
  if (!element || width === 0) return
  if (!round.value) emit('progress', Math.min(Math.max(element.scrollLeft / width, 0), props.items.length - 1))
  const under = indexAt(Math.min(Math.max(Math.round(element.scrollLeft / width), 0), props.items.length - 1))
  if (under !== heading) {
    direction = Math.sign(offset(heading, under))
    heading = under
  }
  drawSoon()
}

function touched(event: TouchEvent) {
  touching = true
  const x = event.touches[0]?.clientX
  const edge = x !== undefined && (x < EDGE_PX || x > window.innerWidth - EDGE_PX)
  if (!moving.value && (edge || (event.target as Element | null)?.closest(blocked))) held.value = true
}
function lifted() {
  touching = false
  held.value = false
  if (!endsByItself && moving.value) waitForQuiet()
}
function waitForQuiet() {
  clearTimeout(quiet)
  quiet = setTimeout(settled, QUIET_MS)
}
/**
 * Whether the pages are on their way to another one: away from where they rest, and not past the
 * first or the last. Pulling past either end (the phone's stretch and bounce) turns nothing, so
 * nothing on the screen acts as if it did; nor does setting the pages straight to one.
 */
function headingSomewhere(): boolean {
  const element = viewport.value
  const width = pageWidth()
  if (!element || width === 0) return false
  const at = element.scrollLeft
  const last = (props.items.length - 1) * width
  return Math.abs(at - placeOf(rested.value) * width) >= 1 && at >= 0 && at <= last
}

function scrolled() {
  if (!moving.value && !headingSomewhere()) return
  moving.value = true
  if (measuring === 0 && typeof requestAnimationFrame !== 'undefined') measuring = requestAnimationFrame(measure)
  if (!endsByItself) waitForQuiet()
}

/** A turn came to rest: drawing moves on, the row is set round the new page, and the parent hears of it. */
function settled() {
  const element = viewport.value
  const width = pageWidth()
  if (!element || width === 0 || touching) return
  moving.value = false
  const place = Math.min(Math.max(Math.round(element.scrollLeft / width), 0), props.items.length - 1)
  const landing = indexAt(place)
  if (landing !== rested.value) {
    // What was pressed on the page being left lets go of the focus, which that page can no longer hold.
    const focused = document.activeElement
    if (focused instanceof HTMLElement && element.contains(focused)) focused.blur()
    rested.value = landing
    void nextTick(() => pin(landing))
  }
  heading = landing
  letGoFar(landing)
  drawSoon()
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
    heading = rested.value
    drawAround(rested.value)
    letGoFar(rested.value)
    await nextTick()
    pin(rested.value)
  },
)
// The one on screen chosen from outside (after Invoice): straight to it.
watch(currentIndex, async (index) => {
  if (index >= 0 && index !== rested.value) {
    rested.value = index
    heading = index
    drawAround(index)
    letGoFar(index)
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
  if (drawing !== 0) cancelAnimationFrame(drawing)
  if (measuring !== 0) cancelAnimationFrame(measuring)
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
        class="min-h-px min-w-0 shrink-0 grow-0 basis-full snap-center snap-always px-1"
        :class="[tight ? '' : 'pb-(--shadow-room)', index === rested ? '' : 'max-h-dvh overflow-hidden', close(index) ? '[transform:translate3d(0,0,0)]' : '']"
        :style="round ? { order: placeOf(index) } : undefined"
        :inert="index !== currentIndex"
      >
        <slot v-if="near(index)" :item="item" :active="index === currentIndex" />
        <SkeletonShapes v-else-if="close(index)" :shape="placeholder ?? 'detail'" />
      </div>
    </div>
  </div>
</template>
