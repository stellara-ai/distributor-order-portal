<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useConnection } from '@/shared/connection'
import { useDeliveryTimesQuery, useSaveDeliveryTimes } from '../../data/queries'
import DeliveryTimesForm from '../components/DeliveryTimesForm.vue'
import OfficeLayout from './OfficeLayout.vue'

/** A business setting: the delivery times chefs may ask for. */
const { t } = useI18n()
const online = useConnection()
const times = useDeliveryTimesQuery()
const save = useSaveDeliveryTimes()
</script>

<template>
  <OfficeLayout :title="t('office.deliveryTimes.title')" :back="{ name: 'office-settings-section', params: { section: 'deliveries' } }">
    <div class="desk:h-full desk:overflow-y-auto">
      <div class="mx-auto max-w-xl px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
        <p v-if="times.isPending.value" class="py-10 text-center text-muted" role="status">{{ t('common.loading') }}</p>
        <DeliveryTimesForm
          v-else-if="times.data.value"
          :setting="times.data.value"
          :saving="save.isPending.value"
          :saved="save.isSuccess.value"
          :failed="save.isError.value"
          :online="online"
          @save="save.mutate($event)"
        />
        <div v-else class="py-10 text-center" role="alert">
          <p class="font-semibold">{{ t('common.loadFailed') }}</p>
          <button
            type="button"
            class="raised pressable mt-3 h-11 rounded-lg border border-key-edge bg-key px-5 font-normal hc:font-semibold active:bg-tap"
            @click="times.refetch()"
          >
            {{ t('common.retry') }}
          </button>
        </div>
      </div>
    </div>
  </OfficeLayout>
</template>
