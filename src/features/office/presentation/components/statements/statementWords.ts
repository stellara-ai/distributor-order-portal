import { useI18n } from 'vue-i18n'

import type { StatementRecord } from '../../../model/payments'

/** Where a statement stands, in one word: being built, ready to send, not sent (a failure), sent, canceled. */
export type StatementStage = 'building' | 'draft' | 'failed' | 'sent' | 'canceled'

export function stageOf(statement: Pick<StatementRecord, 'status' | 'ready' | 'failure'>): StatementStage {
  if (statement.status === 'canceled') return 'canceled'
  if (statement.status === 'sent') return 'sent'
  if (statement.failure) return 'failed'
  return statement.ready ? 'draft' : 'building'
}

/** The stage's word, and the tone it is shown in. */
export function useStatementStage() {
  const { t } = useI18n()
  const words: Record<StatementStage, () => string> = {
    building: () => t('office.statement.stage.building'),
    draft: () => t('office.statement.stage.draft'),
    failed: () => t('office.statement.stage.failed'),
    sent: () => t('office.statement.stage.sent'),
    canceled: () => t('office.statement.stage.canceled'),
  }
  const tones: Record<StatementStage, string> = {
    building: 'text-muted',
    draft: 'text-waiting',
    failed: 'text-problem',
    sent: 'text-ok',
    canceled: 'text-muted',
  }
  return { word: (stage: StatementStage) => words[stage](), tone: (stage: StatementStage) => tones[stage] }
}
