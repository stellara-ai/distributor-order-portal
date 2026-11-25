import { useQuery } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { SignedInUser } from '../model'
import { useSessionSource } from './source'

/** What the signed-in person may open. Read again for another person, never shared between two. */
export function useMembershipsQuery(user: Ref<SignedInUser | undefined>) {
  const source = useSessionSource()
  return useQuery({
    queryKey: computed(() => ['session', 'memberships', user.value?.id]),
    queryFn: () => source.listMemberships(),
    enabled: computed(() => user.value !== undefined),
  })
}
