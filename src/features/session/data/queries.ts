import { useQuery } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import { readBusinessFront } from '@/shared/api/businessFront'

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

/** The business the sign-in page is for, by the address it is opened at; read once per visit. */
export function useBusinessFrontQuery() {
  return useQuery({
    queryKey: ['session', 'business-front', location.host],
    queryFn: () => readBusinessFront(location.host),
    staleTime: Infinity,
    retry: 1,
  })
}
