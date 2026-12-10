<script setup lang="ts">
import { watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

import { demo } from './app/router'
import InstallBanner from './shared/InstallBanner.vue'
import { provideInvoiceOpener } from './shared/invoiceOpener'
import { useFormMessages } from './shared/formMessages'
import { useKeepFocusedVisible } from './shared/keepFocusedVisible'
import NoticeHost from './shared/NoticeHost.vue'
import RouteStage from './shared/RouteStage.vue'
import UpdateNotice from './shared/UpdateNotice.vue'
import { pageTitle, siteName } from './shared/pageTitle'
import { usePreferencesStore } from './shared/preferences'

const { t, locale } = useI18n()

// Applies the language saved on this device before the first screen draws.
usePreferencesStore()

// An invoice number in an order's history opens that invoice; the demo keeps no invoices to open.
if (!demo) provideInvoiceOpener()

// On a touch screen, the field being typed into stays above the keyboard, on every screen.
useKeepFocusedVisible()

// A form's "fill in this field" bubble speaks the page's language, not the phone's.
useFormMessages({ fillIn: () => t('common.fillIn'), badEmail: () => t('common.badEmail') })

// The page title and language follow the chosen language.
watchEffect(() => {
  document.title = pageTitle.value ? `${pageTitle.value}${t('order.summary.separator')}${siteName.value ?? t('app.name')}` : (siteName.value ?? t('app.name'))
  document.documentElement.lang = locale.value
})
</script>

<template>
  <!-- Stops iPhone's blur over the top of the installed app (assets/main.css, .ui-edge-strip). -->
  <div class="ui-edge-strip" aria-hidden="true" />
  <!-- The app as a whole: scaled back behind an open sheet, as on a phone (shared/SheetDialog.vue). -->
  <div data-vaul-drawer-wrapper class="ui-page min-h-dvh">
    <!-- Screens move as a phone's own apps do: see shared/routeMotion.ts. -->
    <RouteStage />
    <NoticeHost />
    <UpdateNotice />
    <InstallBanner />
  </div>
</template>
