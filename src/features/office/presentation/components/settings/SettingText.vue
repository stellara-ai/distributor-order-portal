<script setup lang="ts">
import { ref, watch } from 'vue'

import { usPhone } from '@core/phone'
import PhoneField from '@/shared/PhoneField.vue'

/**
 * A setting typed in. It saves when the person leaves the field or presses Enter, if it changed;
 * Escape puts back what was saved. A phone is typed in the one phone field, and saved only once it is a number.
 */
const props = defineProps<{ id: string; value: string; type?: 'text' | 'email' | 'tel' | 'number' | 'time'; placeholder?: string; invalid?: boolean; inputmode?: 'decimal' | 'numeric' | 'email' | 'tel'; /** Several lines: Enter makes a new line, and it saves on leaving. */ multiline?: boolean }>()
const emit = defineEmits<{ save: [value: string] }>()

const draft = ref(props.value)
watch(
  () => props.value,
  (saved) => (draft.value = saved),
)

function commit() {
  if (props.type === 'tel') {
    const phone = usPhone(draft.value)
    if (phone !== undefined && phone !== props.value) emit('save', phone)
    return
  }
  if (draft.value.trim() !== props.value.trim()) emit('save', draft.value.trim())
}
</script>

<template>
  <textarea
    v-if="multiline"
    :id="id"
    v-model="draft"
    rows="4"
    :placeholder="placeholder"
    class="w-full ui-field px-3 py-2.5 text-base"
    :class="{ 'border-problem': invalid }"
    @blur="commit"
    @keydown.esc="draft = value"
  />
  <PhoneField
    v-else-if="type === 'tel'"
    :id="id"
    v-model="draft"
    :invalid="invalid"
    @blur="commit"
    @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
    @keydown.esc="draft = value"
  />
  <input
    v-else
    :id="id"
    v-model="draft"
    :type="type ?? 'text'"
    :inputmode="inputmode"
    :placeholder="placeholder"
    :aria-invalid="invalid || undefined"
    class="h-12 w-full ui-field px-3 text-base"
    :class="{ 'border-problem': invalid }"
    autocomplete="off"
    @blur="commit"
    @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
    @keydown.esc="draft = value"
  />
</template>
