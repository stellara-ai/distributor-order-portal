<script setup lang="ts">
import { computed, onScopeDispose, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { eventChannels, type EventChange, type EventPlace, type EventSetting, type Side } from '@core/events'
import { offeredChannels } from '@core/notifications'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { isNotAllowed } from '@/shared/notAllowed'
import { useRegion } from '@/shared/region'
import { useDesk } from '@/shared/useDesk'
import { useEventSettingsQuery, useSaveEventSettings, useSaveTellEveryone } from '../../data/eventQueries'
import { columnsOf, eventRows, type EventRow, resetOf } from '../../model/events'
import EventGrid from '../components/events/EventGrid.vue'
import EventList from '../components/events/EventList.vue'
import SettingChoice from '../components/settings/SettingChoice.vue'

/**
 * Notifications and events for one level (owner, 2026-12-07): the business's, with its team and its
 * customers side by side; a client's or a location's, its customers only, and whether everyone at
 * the location is told. A grid on a desk, a list with a sheet per event on a phone. Each tap saves.
 */
const props = defineProps<{ place: EventPlace }>()
const { t } = useI18n()
const desk = useDesk()
const place = toRef(props, 'place')
const query = useEventSettingsQuery(place)
const { region, retry } = useRegion(query)
const saving = useSaveEventSettings(place)
const telling = useSaveTellEveryone(place)

const below = computed(() => Boolean(props.place.clientId || props.place.locationId))
const chosenSide = ref<Side>('team')
const side = computed<Side>(() => (below.value ? 'customers' : chosenSide.value))
const rows = computed(() => (query.data.value ? eventRows(query.data.value, side.value) : []))
const columns = computed(() => columnsOf(side.value))
/** Channels the app cannot send on yet: set ahead, said so. */
const soon = computed<EventSetting[]>(() => eventChannels.filter((channel) => !offeredChannels.includes(channel)))

const error = ref<string>()
const saved = ref(false)
let savedTimer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => clearTimeout(savedTimer))
const done = {
  onSuccess() {
    saved.value = true
    clearTimeout(savedTimer)
    savedTimer = setTimeout(() => (saved.value = false), 2500)
  },
  onError(failure: unknown) {
    error.value = isNotAllowed(failure) ? t('common.notAllowed') : t('events.notSaved')
  },
}
function change(changes: EventChange[]) {
  error.value = undefined
  saving.mutate(changes, done)
}
const reset = (row: EventRow) => change(resetOf(row, side.value))

const everyone = computed(() => query.data.value?.everyone)
const tellWord = (all: boolean) => (all ? t('events.tell.everyone') : t('events.tell.placer'))
/** The business answers for itself; a client or a location may follow the level above. */
const tellOptions = computed(() => [
  ...(below.value && everyone.value ? [{ value: 'follow' as const, label: t('events.tell.follow', { value: tellWord(everyone.value.inherited) }) }] : []),
  { value: 'placer' as const, label: t('events.tell.placer') },
  { value: 'everyone' as const, label: t('events.tell.everyone') },
])
const tellChoice = computed(() => (everyone.value?.own === null ? 'follow' : everyone.value?.own ? 'everyone' : 'placer'))
function tell(choice: 'follow' | 'placer' | 'everyone') {
  error.value = undefined
  telling.mutate(choice === 'follow' ? null : choice === 'everyone', done)
}
const busy = computed(() => telling.isPending.value)
</script>

<template>
  <AsyncRegion :region="region" shape="rows" @retry="retry">
    <div class="space-y-3 px-4 pt-4" :class="{ 'pb-2': desk }">
      <SettingChoice
        v-if="!below"
        :label="t('events.title')"
        :options="[
          { value: 'team', label: t('events.sides.team') },
          { value: 'customers', label: t('events.sides.customers') },
        ]"
        :value="chosenSide"
        @choose="chosenSide = $event"
      />
      <div v-if="everyone && side === 'customers'">
        <p class="font-semibold">{{ t('events.tell.label') }}</p>
        <p class="mb-1.5 text-sm text-muted">{{ t('events.tell.hint') }}</p>
        <SettingChoice :label="t('events.tell.label')" :options="tellOptions" :value="tellChoice" @choose="tell" />
      </div>
      <p v-if="below" class="text-sm text-muted">{{ t('events.aboutBelow') }}</p>
      <!-- Its room kept, so the grid never moves when Saved shows. -->
      <p class="min-h-5 text-sm" :class="error ? 'font-semibold text-problem' : 'text-ok'" :role="error ? 'alert' : 'status'">
        <span v-if="error">{{ error }}</span>
        <span v-else-if="saved" class="ui-motion-enter">{{ t('events.saved') }}</span>
      </p>
    </div>
    <div v-if="desk" class="overflow-x-auto pb-2">
      <EventGrid :rows="rows" :columns="columns" :side="side" :soon="soon" :disabled="busy" @change="change" @reset="reset" />
    </div>
    <EventList v-else :rows="rows" :side="side" :soon="soon" :disabled="busy" @change="change" @reset="reset" />
  </AsyncRegion>
</template>
