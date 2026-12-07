<script setup lang="ts">
import { computed, ref, useAttrs, useId, useTemplateRef, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

import { typingPhone, usPhone } from '@core/phone'

/**
 * Every phone typed in the app (owner, 2026-12-06): the number keypad, shaped as it is typed,
 * (305) 469-1560, the +1 implied. A number already kept (+13054691560) shows the same way. It says
 * so under the field when what is typed is not a US number, once the person leaves it, and a form
 * holding it does not submit until it is one. The server keeps it as +1 and ten digits.
 * The class goes on the field's box; every other attribute (autocomplete, blur, Enter) on the input.
 */
defineOptions({ inheritAttrs: false })
const model = defineModel<string>({ required: true })
/** `invalid`: the screen found it wrong (the server refused it), so the line shows at once. */
const props = defineProps<{ id?: string; required?: boolean; invalid?: boolean }>()
const { t } = useI18n()
const attrs = useAttrs()
const input = useTemplateRef<HTMLInputElement>('input')
const messageId = useId()

const shown = computed(() => typingPhone(model.value))
const left = ref(false)
const valid = computed(() => (model.value.trim() === '' ? !props.required : usPhone(model.value) !== undefined))
const wrong = computed(() => props.invalid || (left.value && model.value.trim() !== '' && !valid.value))

const box = computed(() => attrs.class)
const passed = computed(() => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'class')))

// The form's own check: Save does not go with a number that cannot be one.
watchEffect(() => input.value?.setCustomValidity(valid.value || model.value.trim() === '' ? '' : t('common.badPhone')))

function typed(event: Event) {
  const field = event.target as HTMLInputElement
  const raw = field.value
  const caret = field.selectionStart ?? raw.length
  let before = raw.slice(0, caret).replace(/\D/g, '').length
  if (raw.replace(/\D/g, '').startsWith('1') && before > 0) before -= 1
  const next = typingPhone(raw)
  model.value = next
  field.value = next
  // The caret stays after the same digits, so a change in the middle does not throw it to the end.
  let at = 0
  for (let seen = 0; at < next.length && seen < before; at++) if (/\d/.test(next[at] ?? '')) seen++
  field.setSelectionRange(at, at)
}
</script>

<template>
  <div :class="box">
    <input
      :id="id"
      ref="input"
      :value="shown"
      type="tel"
      inputmode="tel"
      autocomplete="off"
      :required="required"
      :aria-invalid="wrong || undefined"
      :aria-describedby="wrong ? messageId : undefined"
      class="tabular h-12 w-full ui-field px-3 text-base"
      :class="{ 'border-problem': wrong }"
      v-bind="passed"
      @input="typed"
      @blur="left = true"
    />
    <p v-if="wrong" :id="messageId" class="mt-1 text-sm font-semibold text-problem" role="alert">{{ t('common.badPhone') }}</p>
  </div>
</template>
