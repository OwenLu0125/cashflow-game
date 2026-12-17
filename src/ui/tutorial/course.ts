// A path contains only rehearsal choices. Replaying a prefix gives exact undo
// without ever invoking the live game's actions or save adapter.
export interface Lesson {
  title: string
  text: string
  facts: [string, string][]
  actions: (string | { index: number; label: string })[]
}

export interface Course {
  id: 'classic' | 'revenge'
  name: string
  intro: string
  steps: number
  lesson: (path: number[]) => Lesson
  topics: [string, string, string][]
}
