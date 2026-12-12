import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'

/** The height of the element under the template ref `name`, kept up to date as it changes (a strip comes or goes). */
export function useMeasuredHeight(name: string) {
  const element = useTemplateRef<HTMLElement>(name)
  const height = ref(0)
  let sized: ResizeObserver | undefined
  onMounted(() => {
    if (!element.value) return
    sized = new ResizeObserver(() => (height.value = element.value?.offsetHeight ?? 0))
    sized.observe(element.value)
  })
  onBeforeUnmount(() => sized?.disconnect())
  return height
}
