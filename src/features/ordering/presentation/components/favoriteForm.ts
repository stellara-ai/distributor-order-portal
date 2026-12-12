import { DEFAULT_TIME } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed, ref, watch } from 'vue'

import type { FavoriteShown } from './FavoriteSheet.vue'

export interface FavoriteFormInput {
  favorite?: FavoriteShown
  times: string[]
}

export interface FavoriteFormEmit {
  (event: 'save', values: { name: string; days: Weekday[]; at: string; autoSend?: boolean }): void
  (event: 'autoSend', on: boolean): void
}

/**
 * A favorite's form as the phone's sheet and the desk's dialog both hold it: its name, days, time
 * and sending on its own, what changed, and the rules for saving. Sending on its own flipped with the
 * days as saved is saved at once; with days chosen but not yet saved, it goes with them on Save, so it
 * is never turned on for a favorite the server still holds without days.
 */
export function useFavoriteForm(props: FavoriteFormInput, emit: FavoriteFormEmit) {
  const name = ref('')
  const days = ref<Weekday[]>([])
  const at = ref(DEFAULT_TIME)
  const removing = ref(false)
  /** Sending on its own as the form has it: off, and not to be turned on, while no day is chosen. */
  const auto = ref(false)

  /** Back to the favorite as saved: on opening, on Cancel, and when another is opened. */
  function reset() {
    name.value = props.favorite?.name ?? ''
    days.value = [...(props.favorite?.days ?? [])]
    // A time kept from before the cutoff rule, or past a cutoff moved earlier, becomes the latest offered.
    const kept = props.favorite?.at ?? DEFAULT_TIME
    at.value = props.times.includes(kept) ? kept : (props.times.filter((time) => time < kept).at(-1) ?? props.times.at(-1) ?? DEFAULT_TIME)
    removing.value = false
    auto.value = props.favorite?.autoSend?.on ?? false
  }
  watch(() => props.favorite?.id, reset, { immediate: true })
  watch(
    () => props.favorite?.autoSend?.on,
    (on) => (auto.value = on ?? false),
  )
  watch(days, (chosen) => chosen.length === 0 && (auto.value = false))

  const scheduleChanged = computed(
    () => !!props.favorite && (days.value.join() !== props.favorite.days.join() || (days.value.length > 0 && at.value !== props.favorite.at)),
  )
  const autoChanged = computed(() => !!props.favorite?.autoSend && auto.value !== props.favorite.autoSend.on)
  const changed = computed(() => !!props.favorite && (name.value.trim() !== props.favorite.name || scheduleChanged.value || autoChanged.value))
  const valid = computed(() => name.value.trim().length > 0 && (days.value.length === 0 || props.times.includes(at.value)))

  function flipAuto() {
    auto.value = !auto.value
    if (!scheduleChanged.value && props.favorite && props.favorite.days.length > 0) emit('autoSend', auto.value)
  }
  function save() {
    emit('save', { name: name.value.trim(), days: [...days.value], at: at.value, ...(autoChanged.value ? { autoSend: auto.value } : {}) })
  }

  return { name, days, at, auto, removing, changed, valid, reset, flipAuto, save }
}
