<script setup lang="ts">
import { computed, onScopeDispose, shallowRef } from 'vue'
import { type RouteLocationNormalizedLoaded, useRouter } from 'vue-router'

import { motionBetween, type RouteMotion, phoneMoved, watchPhoneSwipes } from './routeMotion'
import { useDesk } from './useDesk'

/**
 * Where screens appear, moving as a phone's apps do (see `routeMotion.ts`). One for the app and
 * one inside the demo's frame: `level` says which screen of the route this one shows, so a
 * screen that stays (the demo's frame) never travels, and a change of the address alone keeps
 * the screen where it is.
 */
const { level = 0 } = defineProps<{ level?: number }>()

const router = useRouter()
const motion = shallowRef<RouteMotion>('ui-route-slide')
const desk = useDesk()
// A swipe from the screen's edge that the phone has already animated is not animated again.
if (typeof window !== 'undefined') watchPhoneSwipes(window, router.options.history)
onScopeDispose(
  router.afterEach((to, from, failure) => {
    if (!failure) motion.value = phoneMoved() ? 'ui-route-none' : motionBetween(to, from, desk.value)
  }),
)

const pushing = computed(() => motion.value.startsWith('ui-phone-push'))
const mode = computed(() => (motion.value === 'ui-route-slide' || motion.value === 'ui-route-fade' ? 'out-in' : undefined))

/** The screen this stage shows: the route's `level`-th part that has a screen of its own. */
const keyOf = (route: RouteLocationNormalizedLoaded) => route.matched.filter((record) => record.components?.default)[level]?.path ?? route.path

// A screen that leaves in a push is lifted out of the page, so it is held where it was on the screen.
let leavingTop = 0
function noteTop(el: Element) {
  leavingTop = el.getBoundingClientRect().top
}
function keepPlace(el: Element) {
  if (!pushing.value || !(el instanceof HTMLElement)) return
  const top = Math.max(leavingTop, 0)
  el.style.top = `${top}px`
  el.scrollTop = top - leavingTop
}
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <Transition :name="motion" :mode="mode" :css="motion !== 'ui-route-none'" @before-leave="noteTop" @leave="keepPlace">
      <component :is="Component" :key="keyOf(route)" />
    </Transition>
  </RouterView>
</template>
