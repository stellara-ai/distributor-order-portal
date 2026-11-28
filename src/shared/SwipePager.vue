<script setup lang="ts" generic="T">
import emblaCarouselVue from 'embla-carousel-vue'
import type { EmblaCarouselType } from 'embla-carousel'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

/**
 * Items shown one at a time, swiped between as pages turn: the next one comes in beside the one
 * under the finger, and a flick carries on at the finger's speed (Embla Carousel's physics, caught
 * again mid-turn). Left for the next, right for the one before. Every item has its page, so a turn
 * never lays the pages out again. The parent hears of a turn as soon as its target is known, so
 * every button acts on the page landed on; but nothing is drawn or resized while pages move: the
 * pages two either side of where the last turn came to rest are drawn ahead (so even a quick second
 * turn lands on a drawn page), and the drawing moves on once a turn has come to rest. Each page is
 * its own layer, as in Embla's own examples, and text is not selected while dragging. The pages
 * beside cannot be focused, pressed or read aloud (inert).
 *
 * A swipe never starts near a screen edge (the phone's own back gesture), on a field, on anything
 * that scrolls sideways, or on what is marked `data-no-swipe`; scrolling up and down always wins.
 *
 * `embla-carousel-vue` is used only here, so it can be swapped.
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
const blocked = 'input, textarea, select, [contenteditable], [data-no-swipe], .overflow-x-auto, .overflow-x-scroll'

const currentIndex = computed(() => props.items.findIndex((item) => props.keyOf(item) === props.current))

/** Where the last turn came to rest: drawing and sizing follow it, never a turn in motion. */
const rested = ref(Math.max(0, currentIndex.value))
const dragging = ref(false)

/** Drawn: two pages either side of where turns rest, round the ends when circular; and the one on screen, always. */
function near(index: number): boolean {
  if (index === currentIndex.value) return true
  const count = props.items.length
  const apart = Math.abs(index - rested.value)
  return apart <= 2 || (props.circular === true && count - apart <= 2)
}

/** Each page's last width, so only a change of width lays them out again. */
const widths = new WeakMap<Element, number>()

const [viewport, embla] = emblaCarouselVue({
  // Opens on the one on screen, so it never shows the first one first.
  startIndex: Math.max(0, currentIndex.value),
  loop: props.circular === true,
  watchSlides: false,
  // Pages sit side by side: only a change of width moves them. A page's height changes as the order
  // beside is drawn, and laying out again then would cancel the swipe's end.
  watchResize: (_api, entries) =>
    entries.some((entry) => {
      const was = widths.get(entry.target)
      widths.set(entry.target, entry.contentRect.width)
      return was !== undefined && Math.abs(was - entry.contentRect.width) > 0.5
    }),
  watchDrag: (_api, event) => {
    const x = 'touches' in event ? event.touches[0]?.clientX : event.clientX
    if (x !== undefined && (x < EDGE_PX || x > window.innerWidth - EDGE_PX)) return false
    return !(event.target as Element | null)?.closest(blocked)
  },
})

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

function selected(api: EmblaCarouselType) {
  // What was pressed on the page being left lets go of the focus, which that page can no longer hold.
  const focused = document.activeElement
  if (focused instanceof HTMLElement && api.rootNode().contains(focused)) focused.blur()
  const landing = props.items[api.selectedScrollSnap()]
  if (landing !== undefined && props.keyOf(landing) !== props.current) emit('change', props.keyOf(landing))
}
function settled(api: EmblaCarouselType) {
  rested.value = api.selectedScrollSnap()
}
const grabbed = () => void (dragging.value = true)
const released = () => void (dragging.value = false)

// The list changed (an order invoiced, a new one in): the pages are laid out again on the one on screen.
watch(
  [embla, () => props.items.map(props.keyOf).join('|')],
  async ([api]) => {
    if (!api) return
    await nextTick()
    rested.value = Math.max(0, currentIndex.value)
    api.reInit({ startIndex: rested.value, loop: props.circular === true })
  },
  { immediate: true },
)
// The one on screen chosen from outside (after Invoice): straight to it.
watch(currentIndex, (index) => {
  const api = embla.value
  if (api && index >= 0 && api.selectedScrollSnap() !== index) {
    api.scrollTo(index, true)
    rested.value = index
  }
})
const listeners = { select: selected, settle: settled, pointerDown: grabbed, pointerUp: released } as const
watch(embla, (api, was) => {
  for (const [name, listener] of Object.entries(listeners)) {
    was?.off(name as keyof typeof listeners, listener)
    api?.on(name as keyof typeof listeners, listener)
  }
})
onBeforeUnmount(() => {
  for (const [name, listener] of Object.entries(listeners)) embla.value?.off(name as keyof typeof listeners, listener)
})

defineExpose({
  next: () => embla.value?.scrollNext(),
  previous: () => embla.value?.scrollPrev(),
})
</script>

<template>
  <div ref="viewport" class="overflow-hidden" style="touch-action: pan-y pinch-zoom" @pointerdown.capture="pressed" @click.capture="tapped">
    <div class="flex items-start" :class="dragging ? 'select-none' : ''">
      <div
        v-for="(item, index) in items"
        :key="keyOf(item)"
        class="min-w-0 shrink-0 grow-0 basis-full px-1 [transform:translate3d(0,0,0)]"
        :class="index === rested ? '' : 'max-h-dvh overflow-hidden'"
        :inert="index !== currentIndex"
      >
        <slot v-if="near(index)" :item="item" :active="index === currentIndex" />
      </div>
    </div>
  </div>
</template>
