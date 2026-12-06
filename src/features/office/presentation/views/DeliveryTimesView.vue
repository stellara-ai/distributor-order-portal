<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useConnection } from '@/shared/connection'
import { useDeliveryTimesQuery, useSaveDeliveryTimes } from '../../data/queries'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRegion } from '@/shared/region'
import DeliveryTimesForm from '../components/DeliveryTimesForm.vue'
import OfficeLayout from './OfficeLayout.vue'

/** A business setting: the delivery times chefs may ask for. */
const { t } = useI18n()
const online = useConnection()
const times = useDeliveryTimesQuery()
const { region, retry } = useRegion(times)
const save = useSaveDeliveryTimes()
</script>

<template>
  <OfficeLayout :title="t('office.deliveryTimes.title')" :back="{ name: 'office-settings-section', params: { section: 'deliveries' } }">
    <div class="ui-under-top-bar desk:h-full desk:overflow-y-auto">
      <div class="mx-auto max-w-xl px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
        <AsyncRegion :region="region" shape="form" @retry="retry">
          <DeliveryTimesForm
            v-if="times.data.value"
            :setting="times.data.value"
            :saving="save.isPending.value"
            :saved="save.isSuccess.value"
            :failed="save.isError.value"
            :online="online"
            @save="save.mutate($event)"
          />
        </AsyncRegion>
      </div>
    </div>
  </OfficeLayout>
</template>
