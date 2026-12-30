// The small part of FirstStep's types that its step-finding code needs.
export type Area = 'study' | 'work' | 'home' | 'wellbeing'
export type Repeat = 'daily' | 'weekdays' | 'weekly' | 'monthly'
export interface NewTask { title: string; area?: Area | null; projectId?: string | null; due?: string | null; dueTime?: string | null; repeat?: Repeat | null; note?: string; today?: string | null; remindAt?: number | null; step?: string | null }
export type ShrinkResult = { result: 'step'; step: string; minutes: number } | { result: 'help' } | { result: 'medical' } | { result: 'manual' }
