import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { LocationAnswers } from '@core/clientSettings'

import { useOfficeSource } from './source'

const settingsKey = (sourceKey: string, clientId: string) => ['office', sourceKey, 'client-settings', clientId]

/** A client's and its locations' own settings, beside the business's. */
export function useClientSettingsQuery(clientId: Ref<string>) {
  const source = useOfficeSource()
  return useQuery({ queryKey: computed(() => settingsKey(source.key, clientId.value)), queryFn: () => source.getClientSettings(clientId.value) })
}

/** A client's or a location's own answer, saved as it is tapped; never retried on its own. */
export function useSaveClientSettings(clientId: Ref<string>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: { clientSigns: boolean | null } | ({ locationId: string } & LocationAnswers)) =>
      'clientSigns' in change ? source.saveClientSettings(clientId.value, change.clientSigns) : source.saveLocationSettings(change.locationId, { seesChanges: change.seesChanges, everyone: change.everyone, tellSigner: change.tellSigner, allowances: change.allowances }),
    retry: 0,
    onError: (error) => console.error('Saving the client’s settings failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKey(source.key, clientId.value) }),
  })
}
