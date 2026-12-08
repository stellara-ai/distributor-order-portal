import { readonly, ref } from 'vue'

/**
 * The Action Center's search on a touch screen asks for the full-screen search drawer, which opens
 * once the Action Center has closed: one count, watched by the drawer beside the screen's tools.
 */
const asked = ref(0)

export const askFind = () => asked.value++
export const findAsked = readonly(asked)
