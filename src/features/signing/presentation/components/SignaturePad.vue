<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * Signing with a finger, a stylus or a mouse. Strokes are kept relative to the pad's size, so
 * they survive a turned tablet, and the page does not scroll under the finger. The ink and the
 * paper are the same in every appearance: the drawing goes on a printed invoice. From the
 * proof of concept.
 */
const props = defineProps<{ disabled?: boolean }>()
const emit = defineEmits<{ change: [empty: boolean] }>()

const { t } = useI18n()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

interface Point {
  x: number
  y: number
}
const strokes: Point[][] = []
let current: Point[] | undefined
let observer: ResizeObserver | undefined

const INK = '#1e3a8a'

/** Matches the drawing's size to what is displayed, for sharp lines. */
function fit() {
  const el = canvas.value
  if (!el) return
  const ratio = window.devicePixelRatio || 1
  const { width, height } = el.getBoundingClientRect()
  el.width = Math.round(width * ratio)
  el.height = Math.round(height * ratio)
  redraw()
}

function redraw() {
  const el = canvas.value
  const ink = el?.getContext('2d')
  if (!el || !ink) return
  const ratio = window.devicePixelRatio || 1
  ink.setTransform(ratio, 0, 0, ratio, 0, 0)
  ink.clearRect(0, 0, el.width, el.height)
  ink.lineWidth = 2.5
  ink.lineCap = 'round'
  ink.lineJoin = 'round'
  ink.strokeStyle = INK
  const width = el.width / ratio
  const height = el.height / ratio
  for (const stroke of strokes) {
    const [first] = stroke
    const last = stroke.at(-1)
    if (!first || !last) continue
    ink.beginPath()
    ink.moveTo(first.x * width, first.y * height)
    // Smooth the line through the midpoints between samples.
    for (let i = 1; i < stroke.length - 1; i += 1) {
      const point = stroke[i]
      const next = stroke[i + 1]
      if (point && next) ink.quadraticCurveTo(point.x * width, point.y * height, ((point.x + next.x) / 2) * width, ((point.y + next.y) / 2) * height)
    }
    ink.lineTo(last.x * width + (stroke.length === 1 ? 0.1 : 0), last.y * height)
    ink.stroke()
  }
}

function pointFrom(event: PointerEvent): Point {
  const box = canvas.value?.getBoundingClientRect()
  if (!box) return { x: 0, y: 0 }
  const within = (value: number) => Math.min(Math.max(value, 0), 1)
  return { x: within((event.clientX - box.left) / box.width), y: within((event.clientY - box.top) / box.height) }
}

function start(event: PointerEvent) {
  if (props.disabled) return
  event.preventDefault()
  canvas.value?.setPointerCapture(event.pointerId)
  current = [pointFrom(event)]
  strokes.push(current)
  redraw()
}

function move(event: PointerEvent) {
  if (!current) return
  event.preventDefault()
  // Every sample the device recorded, not only the last, for smooth lines.
  const samples = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : []
  for (const sample of samples.length > 0 ? samples : [event]) current.push(pointFrom(sample))
  redraw()
}

function end() {
  if (!current) return
  current = undefined
  emit('change', strokes.length === 0)
}

function clear() {
  strokes.length = 0
  current = undefined
  redraw()
  emit('change', true)
}

/** A PNG as base64, on nothing, so it prints on any paper. Undefined when nothing is drawn. */
function image(): string | undefined {
  return strokes.length === 0 ? undefined : canvas.value?.toDataURL('image/png').split(',')[1]
}

defineExpose({ image })

onMounted(() => {
  fit()
  observer = new ResizeObserver(fit)
  if (canvas.value) observer.observe(canvas.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div>
    <div class="relative rounded-lg border-2 border-line-strong bg-white">
      <canvas
        ref="canvas"
        class="block h-56 w-full cursor-crosshair touch-none select-none sm:h-72"
        role="img"
        :aria-label="t('signing.pad')"
        @pointerdown="start"
        @pointermove="move"
        @pointerup="end"
        @pointercancel="end"
      />
      <div class="pointer-events-none absolute inset-x-4 bottom-10 border-b border-neutral-400" />
      <p class="pointer-events-none absolute bottom-3 left-4 text-xs text-neutral-600">{{ t('signing.above') }}</p>
    </div>
    <button type="button" class="pressable mt-1 min-h-11 rounded-lg px-3 font-semibold active:bg-tap disabled:opacity-60" :disabled="disabled" @click="clear">{{ t('signing.clear') }}</button>
  </div>
</template>
