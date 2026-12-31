// Little joys: small pleasures to choose from when choosing is hard. Written by hand, free, and nothing here claims to treat anything.
export type JoySize = 2 | 10 | 30
export const SIZE_NAMES: Record<JoySize, string> = { 2: '2 minutes', 10: '10 minutes', 30: '30 minutes' }
export interface Joy { text: string; icon: 'wind' | 'heart' | 'palette' | 'moon' | 'sprout' | 'leaf' | 'play' | 'book' | 'star' | 'home'; tint: string }
const j = (text: string, icon: Joy['icon'], tint: string): Joy => ({ text, icon, tint })
export const JOYS: Record<JoySize, Joy[]> = {
  2: [j('Look out of a window', 'wind', 'sky'), j('Stretch like a cat', 'leaf', 'mint'), j('Drink something cold', 'sprout', 'butter'), j('Smell something nice', 'heart', 'pink'), j('Shake out your hands', 'star', 'lilac'), j('Play one favourite chorus', 'play', 'peach')],
  10: [j('Step outside', 'wind', 'mint'), j('Message a friend', 'heart', 'pink'), j('Doodle something', 'palette', 'lilac'), j('Lie down, eyes shut', 'moon', 'sky'), j('Dance to two songs', 'play', 'peach'), j('Make a warm drink', 'sprout', 'butter')],
  30: [j('Walk with no plan', 'wind', 'mint'), j('Take a long shower', 'home', 'sky'), j('Read for fun', 'book', 'butter'), j('Call someone you like', 'heart', 'pink'), j('Watch one episode', 'play', 'peach'), j('Make something with your hands', 'palette', 'lilac')],
}
/** What a person can write about how they work best. Every question is optional. */
export const MANUAL: { id: string; ask: string; hint: string }[] = [
  { id: 'start', ask: 'When I can’t start, this helps', hint: 'Music on, shoes on, only opening the file' },
  { id: 'best', ask: 'My best hours look like this', hint: 'Late morning, after food, alone' },
  { id: 'full', ask: 'How I notice it’s too much', hint: 'I open ten tabs, I stop answering' },
  { id: 'calm', ask: 'What settles me', hint: 'Dim light, a walk, being left alone for a bit' },
  { id: 'people', ask: 'How others can help me', hint: 'One question at a time, a message before a call' },
  { id: 'avoid', ask: 'What doesn’t work for me', hint: 'Long lists, being asked “why didn’t you”' },
]
export const manualId = (id: string) => `howto-${id}`
