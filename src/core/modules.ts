// Everything Bloom can grow into. Screens draw what shapeOf() returns; adding a module means adding a line here.
import type { StickerName } from '../ui/stickers.tsx'

export interface ModuleDef { id: string; name: string; kind: 'page' | 'tool'; sticker: StickerName; tint: string; about: string; starts: 'open' | 'tucked' }

export const MODULES: ModuleDef[] = [
  { id: 'home', name: 'Home', kind: 'page', sticker: 'home', tint: 'peach', about: 'Cleaning, repairs, post', starts: 'open' },
  { id: 'me', name: 'Me', kind: 'page', sticker: 'heart', tint: 'pink', about: 'Body, rest, people', starts: 'open' },
  { id: 'body', name: 'Body & Bloom', kind: 'page', sticker: 'flower', tint: 'pink', about: 'Check-ins, cycle, medicines, appointments', starts: 'tucked' },
  { id: 'money', name: 'Money', kind: 'page', sticker: 'coin', tint: 'butter', about: 'Bills, savings, spending', starts: 'tucked' },
  { id: 'meals', name: 'Meals', kind: 'page', sticker: 'bowl', tint: 'mint', about: 'Food and shopping', starts: 'tucked' },
  { id: 'study', name: 'Study', kind: 'page', sticker: 'book', tint: 'sky', about: 'Courses, reading, skills', starts: 'tucked' },
  { id: 'work', name: 'Work', kind: 'page', sticker: 'laptop', tint: 'lilac', about: 'Job, clients, career', starts: 'tucked' },
  { id: 'trips', name: 'Trips', kind: 'page', sticker: 'case', tint: 'lilac', about: 'Travel and days out', starts: 'tucked' },
  { id: 'goals', name: 'Goals', kind: 'page', sticker: 'star', tint: 'butter', about: 'Bigger dreams and projects', starts: 'tucked' },
  { id: 'budget', name: 'Time bar', kind: 'tool', sticker: 'sun', tint: 'butter', about: 'Planned minutes on Today', starts: 'open' },
  { id: 'catcher', name: 'Thought parking', kind: 'tool', sticker: 'flower', tint: 'pink', about: 'A place for stray thoughts, on Now', starts: 'open' },
  { id: 'music', name: 'Music', kind: 'tool', sticker: 'heart', tint: 'sky', about: 'Your playlists on Now', starts: 'open' },
  { id: 'typing', name: 'Typing suggestions', kind: 'tool', sticker: 'star', tint: 'mint', about: 'Offers to finish your words', starts: 'open' },
  { id: 'voice', name: 'Voice notes', kind: 'tool', sticker: 'cloud', tint: 'lilac', about: 'A microphone beside text boxes', starts: 'tucked' },
]
export const moduleById = (id: string | null) => MODULES.find((m) => m.id === id)
export const isPage = (id: string) => moduleById(id)?.kind === 'page'
