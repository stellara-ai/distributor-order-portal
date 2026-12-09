import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'

import type { SigningChoices } from '@core/signing'

import type { ClientFeaturesChange } from '../model/settings'
import { useOfficeSource } from './source'

const settingsKey = (sourceKey: string, clientId: string) => ['office', sourceKey, 'client-settings', clientId]

/** A client's and its locations' own settings, beside the business's. */
export function useClientSettingsQuery(clientId: Ref<string>) {
  const source = useOfficeSource()
  return useQuery({ queryKey: computed(() => settingsKey(source.key, clientId.value)), queryFn: () => source.getClientSettings(clientId.value) })
}

/** Whether the client's people sign on their own device, saved as it is tapped; never retried on its own. */
export function useSaveClientSettings(clientId: Ref<string>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (change: { clientSigns: boolean | null }) => source.saveClientSettings(clientId.value, change.clientSigns),
    retry: 0,
    onError: (error) => console.error('Saving the client’s settings failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKey(source.key, clientId.value) }),
  })
}

/** How the client's invoices are signed, or one location's; saved as it is chosen, never retried on its own. */
export function useSaveSigningChoices(clientId: Ref<string>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ locationId, own }: { locationId: string | null; own: SigningChoices }) => source.saveSigningChoices(clientId.value, locationId, own),
    retry: 0,
    onError: (error) => console.error('Saving how invoices are signed failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKey(source.key, clientId.value) }),
  })
}

/** What the client's people may use, where it differs from the business; saved as it is chosen, never retried on its own. */
export function useSaveClientFeatures(clientId: Ref<string>) {
  const source = useOfficeSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (own: ClientFeaturesChange) => source.saveClientFeatures(clientId.value, own),
    retry: 0,
    onError: (error) => console.error('Saving what the client’s people may use failed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: settingsKey(source.key, clientId.value) }),
  })
}
