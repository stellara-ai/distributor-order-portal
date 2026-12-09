import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Thousandths } from '@core/money'

import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { displayCase } from '@/shared/productName'
import type { Product } from '../../model'

/** What a product row and a product's picture card share. */
export interface ProductLineProps {
  product: Product
  quantity: Thousandths
  /** Undefined when this location has not ordered the product before. */
  usualQuantity?: Thousandths
  editing: boolean
  /** While a send is being settled, or once the office invoiced it, the order cannot change; the frame above says why. */
  locked: boolean
  /** Why this line cannot be changed here: the office changed it on the order being changed. */
  heldNote?: string
}

interface LineEmit {
  (event: 'change', quantity: Thousandths): void
  (event: 'edit'): void
  (event: 'close'): void
}

/**
 * The words and the usual quantity of one product, the same in a row and in a picture card.
 * The usual quantity is a button: one tap makes it this order's quantity. It rests once the
 * quantity is already the usual, and while a send is being settled.
 */
export function useProductLine(props: ProductLineProps, emit: LineEmit) {
  const { t, locale } = useI18n()
  const format = useFormat()

  // A catalog written in capitals reads in normal capitals here; the catalog keeps its own.
  const name = computed(() => displayCase(props.product.name[locale.value as AppLocale]))
  const unit = computed(() => displayCase(props.product.unit[locale.value as AppLocale]))
  /** The business's own words about it, as written; none when it has none. */
  const description = computed(() => props.product.description?.[locale.value as AppLocale] ?? '')
  const price = computed(() => (props.product.unitPrice === null ? t('order.noPrice') : format.money(props.product.unitPrice)))
  const priced = computed(() => props.product.unitPrice !== null)

  // A photo that fails to load is left out, never a broken-image icon.
  const photoFailed = ref(false)
  watch(
    () => props.product.photo,
    () => (photoFailed.value = false),
  )

  const usual = computed(() => (props.usualQuantity !== undefined && props.usualQuantity > 0 ? props.usualQuantity : undefined))
  const canUseUsual = computed(() => usual.value !== undefined && props.quantity !== usual.value && !props.locked && !props.heldNote)
  const useUsualLabel = computed(() =>
    usual.value === undefined ? undefined : t('order.useUsual', { product: name.value, quantity: format.quantity(usual.value) }),
  )

  function useUsual() {
    if (usual.value !== undefined && canUseUsual.value) emit('change', usual.value)
  }

  function toggleEditing() {
    if (props.editing) emit('close')
    else emit('edit')
  }

  return { name, unit, description, price, priced, photoFailed, usual, canUseUsual, useUsualLabel, useUsual, toggleEditing, format }
}
