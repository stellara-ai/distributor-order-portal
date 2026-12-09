<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { type CustomerFeature, featuresInForce } from '@core/customerFeatures'
import { isNotAllowed } from '@/shared/notAllowed'
import { useClientSettingsQuery, useSaveClientFeatures } from '../../data/clientSettingsQueries'
import InheritedChoice from '../components/settings/InheritedChoice.vue'
import { useFeatureWords } from '../components/settings/featureWords'

/**
 * What one client's people can use beyond placing an order, where it differs from the business:
 * each as the business says (named), yes or no, saved as it is tapped. Days on a favorite show only
 * while this client has favorites.
 */
const props = defineProps<{ clientId: string }>()
const { t } = useI18n()
const id = computed(() => props.clientId)
const settings = useClientSettingsQuery(id)
const save = useSaveClientFeatures(id)
const words = useFeatureWords()
const error = ref<string>()

const business = computed(() => featuresInForce(settings.data.value?.defaults.features ?? {}))
const own = computed(() => settings.data.value?.client.features ?? {})
const inForce = computed(() => featuresInForce(settings.data.value?.defaults.features ?? {}, own.value))
const shown = computed<CustomerFeature[]>(() => [
  'favorites',
  'reminders',
  ...(inForce.value.favorites ? (['schedules', ...(inForce.value.schedules ? (['autoSend'] as const) : []), 'suggestFavorites'] as const) : []),
  'pictureView',
])

function choose(feature: CustomerFeature, value: boolean | null) {
  error.value = undefined
  save.mutate({ [feature]: value }, { onError: (failure) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : t('businessSettings.clients.notSaved')) })
}
</script>

<template>
  <section v-if="settings.data.value" class="ui-card mt-3 rounded-lg px-4 py-3" :aria-labelledby="`features-${clientId}`">
    <h2 :id="`features-${clientId}`" class="quiet-label">{{ t('businessSettings.customerFeatures.clientTitle') }}</h2>
    <p class="mb-1 text-sm text-muted">{{ t('businessSettings.customerFeatures.clientIntro') }}</p>
    <div class="divide-y divide-line">
      <InheritedChoice
        v-for="feature in shown"
        :key="feature"
        :label="words.label(feature)"
        :hint="words.hint(feature)"
        :business="business[feature]"
        :value="own[feature] ?? null"
        :disabled="save.isPending.value"
        @choose="choose(feature, $event)"
      />
    </div>
    <p v-if="error" class="pb-2 text-sm font-semibold text-problem" role="alert">{{ error }}</p>
  </section>
</template>
