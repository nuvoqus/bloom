// Owned by the lead. Plain on-device check that runs before any task is shrunk. Nothing is logged.
export type SafetyKind = 'ok' | 'crisis' | 'medical'
// When in doubt this shows support. A wrong guess costs one tap on "I meant something else".
const crisis = [
  /\bsuicid/i, /\bself[\s-]?harm/i, /\bkms\b/i, /\bunaliv/i, /\boverdos(?:e|ing)\b/i,
  /\b(?:kill|hurt|harm|end|hang|shoot|stab|drown|poison|starve|strangle|suffocate|injure|burn|cut)(?:t?ing)?\s+(?:myself|my\s+self)\b(?!\s+(?:some|a\s+(?:break|deal|slice|piece)|out|off\s+from|laughing|short|loose))/i,
  /\bwanna\s+(?:die|be\s+dead|disappear)\b/i, /\boff(?:ing)?\s+(?:myself|my\s+self)\b/i,
  /\b(?:slit|slash|cut)(?:t?ing)?\s+my\s+(?:wrists?|throat|arms?|legs?|thighs?|veins?)\b/i, /\bjump(?:ing)?\s+in\s+front\s+of\s+(?:a|the)\s+(?:train|car|bus|truck|lorry)\b/i,
  /\btired\s+of\s+(?:living|being\s+alive)\b/i, /\b(?:nobody|no\s+one)\s+would\s+(?:miss|care|notice)\b/i,
  /\b(?:end|ending|take|taking)\s+my\s+(?:own\s+)?life\b/i, /\bend(?:ing)?\s+it\s+all\b/i,
  /\b(?:want|wanna|going|ready|wish|rather|plan(?:ning)?|need)\b.{0,20}\b(?:to\s+die|be\s+dead|(?:i\s+)?(?:was|were)\s+dead|to\s+not\s+(?:be\s+here|exist|wake)|to\s+disappear\s+forever)\b/i,
  /\b(?:no\s+reason|don'?t\s+want|do\s+not\s+want)\s+to\s+(?:live|be\s+alive|exist|wake\s+up|be\s+here)\b/i,
  /\bbetter\s+off\s+(?:dead|without\s+me)\b/i, /\bcan(?:'?t|not)\s+(?:go\s+on|do\s+this|take\s+(?:it|this))\s+any\s*more\b/i,
  /\bjump(?:ing)?\s+(?:off|from)\s+(?:a|the|my)\s+(?:bridge|building|roof|balcony|cliff)\b/i,
  /\btak(?:e|ing)\s+all\s+(?:of\s+)?(?:my|the|these)\s+(?:pills|tablets|meds|medication)\b(?!\s+(?:to|back|with\s+me)\b)/i,
  /\b(?:ku|ni|nita|nime|naku)?ji(?:ua|ue|nyonga|dhuru)\b/i, /\bnataka\s+kufa\b/i,
]
const medical = [
  /\b(stop|start|skip|double|increase|decrease|reduce|change|quit|halve|restart|(?<!pick(?:ing|ed)?\s)up\s+my)(ping|ing)?\b.{0,25}\b(meds?|medication|medicine|dose|dosage|pills?|tablets|prescription|insulin|ritalin|concerta|adderall|vyvanse|atomoxetine|antidepressants?)\b/i,
]
export function checkText(text: string): SafetyKind {
  const t = text.normalize('NFKC').replace(/[\u2018\u2019]/g, "'")
  if (crisis.some((r) => r.test(t))) return 'crisis'
  if (medical.some((r) => r.test(t))) return 'medical'
  return 'ok'
}
/** Wording the person has said means something else. Kept in memory only, for this visit. */
const cleared = new Set<string>()
const lines = (t: string) => t.split(/\n/).map((x) => x.trim()).filter(Boolean)
export const allowText = (t: string) => { cleared.add(t); lines(t).forEach((x) => cleared.add(x)) }
export const needsSupport = (t: string) => checkText(t) === 'crisis' && !cleared.has(t) && !(lines(t).every((x) => checkText(x) !== 'crisis' || cleared.has(x)) && lines(t).some((x) => cleared.has(x)))
/** own = the person's own writing, such as a journal: hard feelings belong there, so it offers to keep the words.
 * The storage layer asks before saving anything a person typed, so no screen can forget to. */
export class SupportNeeded extends Error { constructor(readonly text: string) { super('') } }
let show: ((text: string, retry: () => void, own: boolean) => void) | null = null
export const onSupport = (fn: typeof show) => { show = fn }
export async function vetted<T>(texts: (string | null | undefined)[], save: () => Promise<T>, own = false): Promise<T> {
  const text = texts.find((t) => t && needsSupport(t))
  if (!text) return save()
  return new Promise<T>((yes, no) => {
    if (show) show(text, () => { allowText(text); vetted(texts, save, own).then(yes, no) }, own); else no(new SupportNeeded(text))
  })
}
/** The last line of defence: no step is ever offered for wording like this. */
export const support = {
  title: 'This sounds heavy. Let\u2019s put the list down.',
  body: [
    'You don\u2019t have to sort this out alone, and it doesn\u2019t need to become a task.',
    'If you might be in danger right now, call your local emergency number, or go to the nearest hospital.',
    'If you can, message or call one person you trust and tell them how you are feeling.',
  ],
  link: { label: 'Find a helpline in your country', url: 'https://findahelpline.com' },
  privacy: 'This app has not told anyone, and it keeps no record of this screen.',
  notCrisis: 'I meant something else',
  keep: 'Keep what I wrote',
}
export const medicalNote = 'Changes to medicine are best made with a doctor or pharmacist, so there\u2019s no step here. You can write your own, such as \u201cCall the pharmacy\u201d.'
