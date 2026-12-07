import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { RefusedError } from '@core/orderInput'

import { isNotAllowed } from '@/shared/notAllowed'
import { usePrepareStatement as usePrepareChange } from '../../data/queries'

/**
 * Preparing a statement from a screen, through the use case an agent calls: one request id per
 * press, so a second press prepares nothing new, then the statement's page. A client owing nothing
 * gets none, and is told so where the press was.
 */
export function usePrepareStatement() {
  const { t } = useI18n()
  const router = useRouter()
  const change = usePrepareChange()
  const said = ref<string>()

  /** Gives whether a statement was prepared and opened: the client's, or one location's. `replaces` prepares a draft again, for the same location. */
  async function prepare(clientId: string, { replaces, locationId }: { replaces?: string; locationId?: string } = {}): Promise<boolean> {
    said.value = undefined
    try {
      const prepared = await change.mutateAsync({ clientId, requestId: crypto.randomUUID(), ...(replaces ? { replaces } : {}), ...(locationId ? { locationId } : {}) })
      if (prepared.statementId === null) {
        said.value = t('office.statement.nothingOwed')
        return false
      }
      await router.push({ name: 'office-statement', params: { statementId: prepared.statementId } })
      return true
    } catch (error) {
      said.value = isNotAllowed(error)
        ? t('common.notAllowed')
        : error instanceof RefusedError && error.refusal === 'stale'
          ? t('office.statement.stale')
          : t('office.statement.notPrepared')
      return false
    }
  }

  return { prepare, busy: change.isPending, said, clear: () => (said.value = undefined) }
}
