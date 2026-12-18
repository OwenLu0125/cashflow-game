import type { ComponentType } from 'react'

export type GuideControls = { close: () => void; settings: () => void }

export interface Course {
  id: 'classic' | 'revenge'
  name: string
  intro: string
  Guide: ComponentType<GuideControls>
  topics: [string, string, string][]
}

export const button = (id: string) => '[data-testid="'+id+'"]'
