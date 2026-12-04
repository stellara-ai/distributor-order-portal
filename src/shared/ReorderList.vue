<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * A list to put in another order (the day's stops, a person's views bar): drag one by its handle, or
 * move it up or down a place with the arrows; with `say.remove`, each can also be taken out. The finger keeps hold of the stop while it moves, and the
 * others make room. Emits the new order each time a stop is let go or moved. The finger is followed
 * on the whole screen while it holds a stop, so letting go anywhere, at any moment, always lets go:
 * a stop moved past its neighbour can lose the finger on a phone, and would otherwise stay held.
 */
const props = defineProps<{
  items: { id: string; name: string; detail: string }[]
  /** Each stop's name can be pressed, for what else can be done with it. */
  choosable?: boolean
  /** The buttons' names for a screen reader, each with the item's name; a stop's when not given. */
  say?: { drag: (name: string) => string; moveUp: (name: string) => string; moveDown: (name: string) => string; remove?: (name: string) => string }
  /** Leaves out the place numbers, for a list whose order is not a count. */
  unnumbered?: boolean
}>()
const emit = defineEmits<{ reorder: [ids: string[]]; choose: [id: string]; remove: [id: string] }>()
const { t } = useI18n()
const words = computed(
  () =>
    props.say ?? {
      drag: (name: string) => t('drive.stops.drag', { name }),
      moveUp: (name: string) => t('drive.stops.moveUp', { name }),
      moveDown: (name: string) => t('drive.stops.moveDown', { name }),
    },
)

const order = ref(props.items.map((item) => item.id))
watch(
  () => props.items.map((item) => item.id).join(),
  () => (order.value = props.items.map((item) => item.id)),
)
const byId = (id: string) => props.items.find((item) => item.id === id)

function move(from: number, to: number) {
  if (to < 0 || to >= order.value.length) return
  const next = [...order.value]
  const [id] = next.splice(from, 1)
  if (id === undefined) return
  next.splice(to, 0, id)
  order.value = next
  emit('reorder', next)
}

// Dragging: the held stop follows the finger; passing the middle of a neighbour swaps them.
const list = useTemplateRef<HTMLOListElement>('list')
const dragging = ref<string>()
const offset = ref(0)
let startY = 0
let before: string[] = []

function rows(): HTMLElement[] {
  return [...(list.value?.querySelectorAll<HTMLElement>(':scope > li') ?? [])]
}

/** The finger holding a stop, so a second finger changes nothing. */
let holding: number | undefined

function grab(event: PointerEvent, id: string) {
  if (dragging.value) return
  holding = event.pointerId
  dragging.value = id
  startY = event.clientY
  offset.value = 0
  before = [...order.value]
  window.addEventListener('pointermove', follow)
  window.addEventListener('pointerup', letGo)
  window.addEventListener('pointercancel', letGo)
}

function stopFollowing() {
  window.removeEventListener('pointermove', follow)
  window.removeEventListener('pointerup', letGo)
  window.removeEventListener('pointercancel', letGo)
  holding = undefined
}
onBeforeUnmount(stopFollowing)

function follow(event: PointerEvent) {
  if (!dragging.value || event.pointerId !== holding) return
  offset.value = event.clientY - startY
  const index = order.value.indexOf(dragging.value)
  const all = rows()
  const held = all[index]
  if (!held) return
  const gap = 8
  const below = all[index + 1]
  const above = all[index - 1]
  if (below && offset.value > below.offsetHeight / 2) {
    swap(index, index + 1)
    startY += below.offsetHeight + gap
    offset.value -= below.offsetHeight + gap
  } else if (above && offset.value < -above.offsetHeight / 2) {
    swap(index, index - 1)
    startY -= above.offsetHeight + gap
    offset.value += above.offsetHeight + gap
  }
}

function swap(from: number, to: number) {
  const next = [...order.value]
  const [id] = next.splice(from, 1)
  if (id !== undefined) next.splice(to, 0, id)
  order.value = next
}

function letGo(event: PointerEvent) {
  if (!dragging.value || event.pointerId !== holding) return
  stopFollowing()
  dragging.value = undefined
  offset.value = 0
  if (order.value.join() !== before.join()) emit('reorder', order.value)
}
</script>

<template>
  <ol ref="list" class="space-y-2">
    <li
      v-for="(id, index) in order"
      :key="id"
      class="flex items-center gap-2 rounded-lg border border-line bg-chosen py-2 pr-2 pl-1"
      :class="dragging === id ? 'relative z-10 shadow-float' : 'transition-transform duration-150'"
      :style="dragging === id ? { transform: `translateY(${offset}px)` } : undefined"
    >
      <button
        type="button"
        class="flex size-12 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted active:cursor-grabbing active:bg-tap"
        :aria-label="words.drag(byId(id)?.name ?? '')"
        @pointerdown="grab($event, id)"
      >
        <AppIcon name="grip" :size="26" />
      </button>
      <span v-if="!unnumbered" class="tabular w-7 shrink-0 text-center text-lg font-bold text-brand-text">{{ index + 1 }}</span>
      <component
        :is="choosable ? 'button' : 'span'"
        :type="choosable ? 'button' : undefined"
        class="min-w-0 flex-1 text-left"
        :class="choosable ? 'pressable -my-2 rounded-lg py-2 active:bg-tap' : ''"
        @click="choosable && emit('choose', id)"
      >
        <span class="block text-lg leading-snug font-semibold [overflow-wrap:anywhere]">{{ byId(id)?.name }}</span>
        <span class="block text-sm text-muted [overflow-wrap:anywhere]">{{ byId(id)?.detail }}</span>
      </component>
      <button
        type="button"
        class="pressable flex size-12 shrink-0 items-center justify-center rounded-lg border border-key-edge bg-key active:bg-tap disabled:opacity-40"
        :disabled="index === 0"
        :aria-label="words.moveUp(byId(id)?.name ?? '')"
        @click="move(index, index - 1)"
      >
        <AppIcon name="arrow-up" :size="22" />
      </button>
      <button
        type="button"
        class="pressable flex size-12 shrink-0 items-center justify-center rounded-lg border border-key-edge bg-key active:bg-tap disabled:opacity-40"
        :disabled="index === order.length - 1"
        :aria-label="words.moveDown(byId(id)?.name ?? '')"
        @click="move(index, index + 1)"
      >
        <AppIcon name="arrow-down" :size="22" />
      </button>
      <button
        v-if="words.remove"
        type="button"
        class="pressable flex size-12 shrink-0 items-center justify-center rounded-lg text-problem active:bg-problem-tint"
        :aria-label="words.remove(byId(id)?.name ?? '')"
        @click="emit('remove', id)"
      >
        <AppIcon name="minus" :size="22" />
      </button>
    </li>
  </ol>
</template>
