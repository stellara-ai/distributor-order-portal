import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import type { IsoDate } from '@core/ordering'
import { useDriveDaysQuery } from '../../data/queries'

/** The day the driver is looking at, kept in the link (`?day=`); today when it says none, or one not offered. */
export function useDriveDay() {
  const route = useRoute()
  const router = useRouter()
  const days = useDriveDaysQuery()

  const day = computed<IsoDate | undefined>(() => {
    const offered = days.data.value
    if (!offered) return undefined
    const asked = route.query.day
    return typeof asked === 'string' && offered.days.includes(asked) ? asked : offered.today
  })

  /** Today leaves the link clean. */
  function choose(chosen: IsoDate) {
    const rest = { ...route.query }
    delete rest.day
    void router.replace({ query: chosen === days.data.value?.today ? rest : { ...rest, day: chosen } })
  }

  /** The link's own day, carried to the next screen. */
  const dayQuery = computed(() => (typeof route.query.day === 'string' ? { day: route.query.day } : {}))

  return { days, day, choose, dayQuery }
}
