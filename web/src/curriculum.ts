import type { ComponentType } from 'react'
import type { BatchResult, Card, ConventionConflict, QueueDiagram } from './api'
import type { LocalQuestion } from './convention'
import type { LocalVaultPort } from './sqlite'

export type Curriculum = {
  id: string
  document: string
  initialize(db: LocalVaultPort): Promise<void>
  estimates: Record<string, number>
  rearTopics: Set<string>
  translations: Map<string, string>
  lesson(conflict: ConventionConflict | null): {
    cards: Card[]
    questions: LocalQuestion[]
    steps: string[]
    diagram: QueueDiagram
  }
  Panel: ComponentType<{ diagram: QueueDiagram; active?: string | null; visible: boolean }>
  Review: ComponentType<{ grade: BatchResult['feedback'][number]; result: BatchResult }>
}

export const curriculum: Curriculum | null = null
