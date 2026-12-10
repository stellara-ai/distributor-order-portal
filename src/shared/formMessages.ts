import { onScopeDispose } from 'vue'

/**
 * The browser's own "Fill out this field" bubble speaks the phone's language, not the page's: on a
 * page in Spanish an English phone says it in English. This gives every form's bubble the page's
 * words instead, once for the whole app (installed in `App.vue`). A form may say it inline instead,
 * as sign-in does.
 */
export function useFormMessages(words: { fillIn: () => string; badEmail: () => string }) {
  function invalid(event: Event) {
    const field = event.target
    if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return
    field.setCustomValidity('')
    if (field.validity.valueMissing) field.setCustomValidity(words.fillIn())
    else if (field.validity.typeMismatch && field.type === 'email') field.setCustomValidity(words.badEmail())
  }
  // Typing again clears it, so the browser checks the field afresh.
  function input(event: Event) {
    const field = event.target
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) field.setCustomValidity('')
  }
  document.addEventListener('invalid', invalid, true)
  document.addEventListener('input', input, true)
  document.addEventListener('change', input, true)
  onScopeDispose(() => {
    document.removeEventListener('invalid', invalid, true)
    document.removeEventListener('input', input, true)
    document.removeEventListener('change', input, true)
  })
}
