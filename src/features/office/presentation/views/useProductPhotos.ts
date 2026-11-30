import { computed, type Ref, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { RefusedError } from '@core/orderInput'
import type { ProductBook, ProductRecord } from '@core/products'
import { isNotAllowed } from '@/shared/notAllowed'
import { squarePhotos } from '@/shared/squarePhoto'
import { useDesk } from '@/shared/useDesk'
import { useAnswerPhoto, useGeneratePhoto, usePhotoRequestsQuery, useProductPhotoLinks, useSetProductPhoto } from '../../data/productQueries'

/**
 * Everything about the products' photos on Negocio, Productos: the small photos beside each row on
 * a desk (phones show none), the open product's photo in its sheet, uploading or removing one, and
 * generating one, which nobody waits for: the request shows "Generating…" on the product, the photo
 * appears the moment it arrives (taken at once by a product without one, with Undo; otherwise kept
 * only on Keep), and the person who asked is notified wherever they are.
 */
export function useProductPhotos(book: Ref<ProductBook | undefined>, open: Ref<string | undefined>) {
  const { t } = useI18n()
  const desk = useDesk()
  const setPhoto = useSetProductPhoto()
  const generating = useGeneratePhoto()
  const answering = useAnswerPhoto()
  const requests = usePhotoRequestsQuery(computed(() => Boolean(book.value?.photoGenerator)))

  /** The newest request for the product that is on its way or waits for an answer. */
  const requestOf = (productId: string) => requests.data.value?.find((request) => request.productId === productId)
  const openProduct = computed(() => book.value?.products.find((product) => product.id === open.value))
  const openRequest = computed(() => (open.value ? requestOf(open.value) : undefined))

  const listed = computed(() => (desk.value ? (book.value?.products ?? []).flatMap((product) => (product.photo ? [product.photo.thumb ?? product.photo.large] : [])) : []))
  const shownLarge = computed(() => [openProduct.value?.photo?.large, openRequest.value?.photo?.large].filter((path): path is string => Boolean(path)))
  const links = useProductPhotoLinks(computed(() => [...listed.value, ...shownLarge.value]))
  const linkOf = (path: string | undefined) => (path ? links.data.value?.get(path) : undefined)
  const thumbOf = (product: ProductRecord) => linkOf(product.photo ? (product.photo.thumb ?? product.photo.large) : undefined)

  const making = ref(false)
  const error = ref<string>()
  const failed = (failure: unknown, otherwise: string) => (error.value = isNotAllowed(failure) ? t('common.notAllowed') : otherwise)

  async function pick(productId: string, file: File) {
    error.value = undefined
    making.value = true
    try {
      setPhoto.mutate({ productId, photo: await squarePhotos(file) }, { onError: (failure) => failed(failure, t('businessSettings.products.photoNotSaved')) })
    } catch {
      error.value = t('businessSettings.products.unreadablePhoto')
    } finally {
      making.value = false
    }
  }
  function remove(productId: string) {
    error.value = undefined
    setPhoto.mutate({ productId, photo: null }, { onError: (failure) => failed(failure, t('businessSettings.products.photoNotSaved')) })
  }
  function generate(productId: string) {
    error.value = undefined
    generating.mutate(productId, { onError: (failure) => failed(failure, failure instanceof RefusedError && failure.refusal === 'failed' ? t('businessSettings.products.generateFailed') : t('businessSettings.products.photoNotSaved')) })
  }
  function answer(requestId: string, given: 'keep' | 'discard' | 'undo') {
    error.value = undefined
    answering.mutate({ requestId, answer: given }, { onError: (failure) => failed(failure, t('businessSettings.products.photoNotSaved')) })
  }

  /** What the open product's sheet shows about its photo. */
  const sheet = computed(() => ({
    url: linkOf(openProduct.value?.photo?.large),
    // Saving a photo or an answer; asking the generator is not saving, and a second press starts nothing new.
    busy: making.value || setPhoto.isPending.value || answering.isPending.value,
    error: error.value,
    canGenerate: Boolean(book.value?.photoGenerator),
    ...(openRequest.value ? { request: { id: openRequest.value.id, status: openRequest.value.status, url: linkOf(openRequest.value.photo?.large) } } : {}),
  }))

  return { desk, thumbOf, requestOf, sheet, pick, remove, generate, answer, clearError: () => (error.value = undefined) }
}
