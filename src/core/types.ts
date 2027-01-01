export type Energy = 'low' | 'mid' | 'high'
/** What the person says they want from today. */
export type Intent = 'plan' | 'start' | 'focus' | 'create' | 'admin' | 'study' | 'catchup' | 'sort' | 'slow' | 'reflect'
export type Attention = 'scattered' | 'steady' | 'focused'
export type BlockId = 'due' | 'money' | 'meds' | 'checkin' | 'anchors' | 'basics' | 'budget' | 'capture' | 'study' | 'ideas' | 'small' | 'triage' | 'lately' | 'garden'
export type BlockVariant = 'list' | 'cards' | 'single' | 'clock' | 'timeline' | 'recover'
export interface Block { id: BlockId; variant: BlockVariant }
export type AnchorView = 'auto' | 'cards' | 'single' | 'clock'
export type StudyView = 'auto' | 'cards' | 'single' | 'timeline'
export type TaskStatus = 'open' | 'done' | 'dropped'
/** What a captured thing is, if the person said so. Only tasks are ever suggested as something to do. */
export type TaskKind = 'task' | 'thought' | 'idea' | 'worry' | 'note'

export interface Task {
  id: string
  title: string
  /** One tiny first action, or null. */
  step: string | null
  note: string
  /** The Life page it lives on. null = Inbox. */
  areaId: string | null
  /** The part of life it feeds, when the person said so. 'none' = none of them. Missing = Bloom reads it from what the task belongs to. */
  part?: string
  /** It became a certificate. Only its logged time is still kept here, so nothing else shows it. */
  turned?: true
  /** Something to look forward to (true), or plainly a task (false). Missing = the name decides. */
  plan?: boolean
  status: TaskStatus
  minutes: number
  /** The local day it must be done by, or null. */
  due: string | null
  /** The local day it is an Anchor for. null = not an Anchor. */
  anchorDate: string | null
  /** Order among that day's Anchors. */
  anchoredAt: number
  createdAt: number
  updatedAt: number
  completedAt: number | null
  /** The day it was done is known, the hour is not. */
  noHour?: boolean
  /** The assignment this is a step of, or null. A step is an ordinary task, so every screen can use it. */
  assessmentId: string | null
  /** The day the plan hopes for. Soft: missing it is never shown as late. */
  aim: string | null
  /** Where the person got to, in their own words, and when they were last asked. */
  leftOff: string
  leftAt: number | null
  /** Missing or null = not said, so it may be a task. */
  kind?: TaskKind | null
  /** Tiny steps already done, oldest first. Missing on tasks from before 0.6. */
  did?: string[]
  /** The day of each of those, in the same order, or ''. Shorter or missing = the oldest have no day. */
  didOn?: string[]
  /** Smaller to-dos under a step, found by the words of that step. */
  subs?: { of: string; list: Sub[] }[]
  /** The tiny steps after `step`, in order. */
  steps?: string[]
  /** How long it really took so far, in the person's own word, and when they said so. Clocks started later are added. */
  took?: { min: number; at: number }
  /** Minutes the person asked Bloom to suggest when this comes up again. */
  usual?: number | null
  /** Who has it now, in the person's words. Bloom stops offering it, and never contacts anyone. */
  withWho?: string | null
  /** The project, chapter, meeting or other item it belongs to. */
  itemId: string | null
  /** Comes back after it is done. */
  repeat: Repeat | null
  /** Sleeps until this day. Never set later than its due day. */
  wakes: string | null
  /** Waits for this other task. */
  after: string | null
  /** Its place in the list of its space, when the person put that list in order. */
  rank?: number
  /** The person marked it as mattering more. */
  star: boolean
  /** The person has said where it goes, so the Inbox leaves it alone. */
  sorted?: boolean
  /** Which of the day's three targets the person said it is. */
  role?: Role
  /** On a finished repeating task: the copy made for next time, and how it repeated. */
  copyId?: string | null
  repeated?: Repeat | null
}
export interface DayBlock { id: string; name: string; start: string; min: number }
export type Role = 'dream' | 'deadline' | 'upkeep'
export type Repeat = 'day' | 'week' | 'fortnight' | 'month' | 'quarter' | 'year'
/** Anything a life space holds: a paper, a person, a dream, a journal entry. What it may contain is in kinds.ts. */
/** A to-do under a subtask. `on` is the day it was done. It may hold one more level. */
export interface Sub { text: string; on?: string; subs?: Sub[] }
export interface Item { id: string; kind: string; /** The space it lives in, when that is not its kind's own. */ page?: string | null; title: string; body: string; date: string | null; state: string; fields: Record<string, string>; tags: string[]; links: string[]; courseId: string | null; createdAt: number; updatedAt: number }
/** A question to practise. gap = days until it comes back. */
export interface Card { id: string; topic: string; front: string; back: string; due: string; gap: number; seen: number; itemId: string | null; createdAt: number; updatedAt: number }
/** Something happened on a day: a habit, or a hello to a person. */
export interface Tick { id: string; itemId: string; date: string; createdAt: number; updatedAt: number; /** How many that day, for a habit that is counted. Missing = once. */ n?: number | null }
/** A kept copy of a draft. */
export interface Draft { id: string; itemId: string; body: string; words: number; createdAt: number; updatedAt: number }
/** A picture or document on this device. The contents are in blobs. */
export interface FileRow { id: string; itemId: string; name: string; mime: string; size: number; createdAt: number; updatedAt: number }

/** A module of the degree. */
/** One module of a course. `on` is the day it was done. */
export interface CoursePart { id: string; name: string; hours?: number; on?: string }
/** What a course is for: a certificate for work, or a degree with assignments and classes. */
export type Track = 'career' | 'degree'
export interface Course {
  id: string; name: string; term: string; credits: number | null; teacher: string; finished: boolean; createdAt: number; updatedAt: number
  /** Missing = never said, so it is read from what the course holds. */
  track?: Track
  parts?: CoursePart[]
  /** Used when the modules don't say. */
  hours?: number | null
  /** The programme it belongs to, by name. */
  group?: string
  /** Its place in that programme. */
  rank?: number
  url?: string
  /** The day it was finished. */
  ended?: string
}
export interface Requirement { id: string; text: string; covered: boolean }
export type AssessmentKind = 'coursework' | 'exam' | 'project'
/** An assignment, exam or project. status 'done' = handed in. */
export interface Assessment {
  id: string; courseId: string | null; title: string; kind: AssessmentKind; due: string | null
  /** Per cent of the module, and the mark out of 100. */
  weight: number | null; grade: number | null
  brief: string; rubric: Requirement[]; status: TaskStatus; createdAt: number; updatedAt: number; completedAt: number | null
}
/** Something at a set day. weekly repeats it on the same weekday, up to and including `until`. */
export interface EventRow { id: string; title: string; date: string; start: string | null; end: string | null; weekly: boolean; until: string | null; courseId: string | null; note: string; /** Minutes to get ready and get there. */ leave?: number | null; createdAt: number; updatedAt: number; /** Never saved: put on while showing. Set when it lives in the person's other calendar. */ out?: { where: string; link: string | null }; /** Never saved: weeks that were moved or cancelled in the other calendar. */ not?: string[] }

/** id is the local date. */
export interface Day {
  id: string
  /** The inner weather: how clear thinking feels. low = misty, mid = cloudy, high = sunny. null = not said; treated as 'mid'. */
  energy: Energy | null
  /** Physical energy, kept apart from the weather. null = not said. */
  body: Energy | null
  /** How many things the person decided today has room for. null = use the suggestion. */
  room: number | null
  /** Booked things whose waiting card was put away for the day. */
  waitOff?: string[]
  /** Minutes each part of the day moved later today, by its id. */
  late?: Record<string, number>
  /** The person passed on today's check-in, so Today stops asking. */
  skipped: boolean
  budgetMinutes: number | null
  survival: boolean
  intent: Intent | null
  /** What the person says, never a guess. null = not said. */
  attention: Attention | null
  /** Free minutes, and when they run out. After that they no longer count. */
  freeMin: number | null
  freeUntil: number | null
  basicsDone: string[]
  /** Tasks picked for this day the evening before, as cards to go through. dealt = the ones already answered. */
  plan: string[]
  dealt: string[]
  /** The order the person put the day's tasks in. Ones it doesn't name come after. */
  order?: string[]
}

export interface Session {
  id: string
  taskId: string
  startedAt: number
  plannedMin: number
  endsAt: number
  /** Milliseconds left while paused, else null. */
  leftMs: number | null
  outcome: 'live' | 'done' | 'stopped'
  endedAt: number | null
  /** Minutes the timer really ran. Set when it ends. */
  ranMin: number | null
  /** When the person last said they were still there, and how often in a row. Missing on sessions from before 0.6. */
  seenAt?: number
  yes?: number
  /** How far the person said they got. Missing = not said. */
  how?: How
  /** The clock counts up, with no end. plannedMin and endsAt then only hold the sum. */
  open?: boolean
  /** When it was paused, and when to ask about carrying on if the person asked for more time. */
  pausedAt?: number
  nudgeAt?: number
}
export type How = 'all' | 'part' | 'some'
/** A rest under way. until = null means no set length. */
export interface RestNow { from: number; until: number | null; /** The little joy chosen for it. */ what?: string }

/** The "Still there?" question. every = minutes into a long timer, 0 = only when a timer ends. nightQuiet = no sound from 22:00 to 7:00. back = minutes after a pause before asking about carrying on, and whether a break that is over asks too: 0 = never, missing = 10. */
export interface StillPrefs { on: boolean; every: number; sound: boolean; nightQuiet: boolean; back?: number }

export type ModuleSize = 'tucked' | 'simple'
/** The saved state of one module. No row = as it came. */
export interface ModuleRow { id: string; size: ModuleSize; changedAt: number; /** The person's own name for the space. */ name?: string }

/** An answer to one offer. */
export interface OfferRow { id: string; yes: boolean; value: string; previous: string; answeredOn: string }

/** One line of the bare-essentials list. */
export interface Basic { id: string; text: string; order: number }

/** A link to a playlist or song, copied from a music app. */
export interface MusicLink { id: string; url: string; name: string }
/** A recording on this device. The sound itself is in the audio table, so screens stay quick. used = its words are in a text box or saved. */
export interface VoiceRow { id: string; at: number; seconds: number; mime: string; used: boolean }
export interface AudioRow { id: string; data: ArrayBuffer }

export type Bleeding = 'none' | 'spotting' | 'light' | 'medium' | 'heavy'
type Three = 1 | 2 | 3 | null
/** One day of the health journal. id is the local date. null always means "not said", never zero. */
export interface CheckIn { id: string; energy: Three; mood: Three; stress: Three; focus: Three; sleep: number | null; weight: number | null; food: Three; movement: number | null; bleeding: Bleeding | null; symptoms: Record<string, 1 | 2 | 3>; note: string; createdAt: number; updatedAt: number }
export interface Med { id: string; name: string; dose: string; times: string[]; startedOn: string; stoppedOn: string | null; note: string; createdAt: number; updatedAt: number }
/** A dose the person ticked. No row means it was not ticked, which is not the same as missed. */
export interface Dose { id: string; medId: string; date: string; time: string; takenAt: number; createdAt: number; updatedAt: number }
/** A result a clinician ordered, copied as it was written. Bloom never interprets it. */
export interface LabResult { id: string; date: string; name: string; value: string; unit: string; range: string; source: string; createdAt: number; updatedAt: number }
export interface Question { id: string; text: string; asked: boolean; answer: string; createdAt: number; updatedAt: number }
/** What the health journal shows. Weight starts off. lighter = the person agreed that a low check-in may offer an easier day. */
export interface HealthPrefs { symptoms: string[]; track: string[]; lighter: boolean; hushed: string[] }

export type Currency = 'RWF' | 'UGX' | 'BIF' | 'KES' | 'TZS' | 'USD' | 'EUR' | 'GBP' | 'ZAR' | 'NGN' | 'GHS' | 'ETB' | 'CDF' | 'INR' | 'CAD' | 'AUD' | 'CHF' | 'AED' | 'CNY' | 'JPY'
export type AccountKind = 'cash' | 'mobile' | 'bank' | 'savings' | 'debt'
/** Amounts everywhere are whole numbers of the smallest unit (francs, cents). counted = what the person said was in it, on countedOn at countedAt; only later entries move it. A debt is below zero. */
export interface Account { id: string; name: string; kind: AccountKind; currency: Currency; counted: number; countedOn: string; countedAt: number; closed: boolean; createdAt: number; updatedAt: number }
export type Avoid = 'forgotten' | 'late' | 'double' | 'unused'
/** What an entry said before someone changed it. */
export interface Fix { at: number; amount: number; date: string; what: string }
/** One movement of money. Out is below zero. gone = taken out by the person, kept as a record. review = from a bank file and not checked yet. pairId joins the two halves of a transfer. clearedAt = when a payment on its way went through. correct = a note of the difference found at a balance check; it never counts. */
export interface Entry { id: string; accountId: string; date: string; amount: number; kind: 'spend' | 'income' | 'refund' | 'transfer' | 'correct'; what: string; category: string; pending: boolean; clearedAt: number | null; review: boolean; gone: boolean; pairId: string | null; billId: string | null; potId: string | null; oops: Avoid | null; key: string | null; fixes: Fix[]; createdAt: number; updatedAt: number }
/** A bill, subscription or expected income. amount is above zero; 0 = it varies. seenOn = when a subscription was last looked at. */
export interface Bill { id: string; name: string; kind: 'bill' | 'subscription' | 'income'; amount: number; currency: Currency; accountId: string | null; every: 'once' | 'week' | 'month' | 'quarter' | 'year'; next: string | null; day: number; category: string; seenOn: string; ended: boolean; createdAt: number; updatedAt: number }
/** Money kept for something. apart = it already sits in a savings account. fun = for enjoying, no questions asked. */
export interface Pot { id: string; name: string; fun: boolean; target: number | null; by: string | null; put: number; currency: Currency; apart: boolean; ended: boolean; createdAt: number; updatedAt: number }
export interface Wish { id: string; name: string; price: number; currency: Currency; why: string; mood: Three; until: string | null; state: 'want' | 'bought' | 'gone'; createdAt: number; updatedAt: number }
/** rates: how much of the main currency one unit is worth, where that came from and when. budgets are per month in the main currency. */
export interface MoneyPrefs { currency: Currency; buffer: number; horizon: 'payday' | 'week' | 'month'; budgets: Record<string, number>; rates: Partial<Record<Currency, { rate: number; on: string; from: string }>>; hide: boolean; dateOn: string | null }

export interface Prefs {
  id: 'prefs'
  welcomed: boolean
  startedOn: string
  lastOpenOn: string
  timerMin: number
  still: StillPrefs
  /** The person chose the timer length by hand, so no pattern may change it. */
  timerByHand: boolean
  nowTaskId: string | null
  rest: RestNow | null
  /** Ask how the person is before the day's list. Asked unless this is false. */
  askFirst?: boolean
  /** The card before something booked. Shown unless this is false. */
  waiting?: boolean
  /** Blocks that always show on Today. */
  pins: BlockId[]
  /** A saved layout that no rule may change, or null. */
  lockedLayout: Block[] | null
  anchorView: AnchorView
  studyView: StudyView
  calendarView: 'day' | 'week' | 'month' | 'year'
  /** How often Bloom may offer a change. */
  offers: 'off' | 'seldom' | 'normal'
  /** Looks are separate from how Bloom works. */
  theme: 'cream' | 'lilac' | 'blossom' | 'mint' | 'sky' | 'quiet'
  mode: 'auto' | 'light' | 'dark'
  calm: boolean
  /** The sky moves, unless this is false. */
  moving?: boolean
  /** The tiles at the top of Today, and the three targets. Shown unless false. */
  glance?: boolean
  targets?: boolean
  /** The bookshelf on Today. Shown unless false. */
  shelf?: boolean
  /** The coloured parts of a day, and whether weekends have them. */
  blocks?: DayBlock[]
  weekends?: boolean
  /** The parts of life on the board: renamed, left out or added, and the three that feed the rest. Missing = the usual eight. */
  wheel?: AreaSet[]
  /** Books hoped for in a year, by year, or by year and kind as in 2027/Fiction. Only if the person sets it. */
  books?: Record<string, number>
  /** The person's own order of the boxes in My Life. Ones it doesn't name come after. */
  tiles?: string[]
  /** One line for a month's jar, by month (2027-01): what the person is proud of. */
  proud?: Record<string, string>
  /** What to set up before starting, in the person's words. Missing = Bloom's own four. */
  setup?: string[]
  letters: 'clear' | 'airy' | 'story'
  size: 'normal' | 'large'
  music: MusicLink[]
  health: HealthPrefs
  money: MoneyPrefs
  /** The day a backup was last saved from this device, or null. */
  backupOn: string | null
}

export interface AreaSet { id: string; name?: string; off?: boolean; /** One of the three that feed the rest. */ focus?: boolean }
/** One line of what changed in the layout and why. */
export interface HistoryRow { id: string; at: number; text: string }

export interface Snapshot { history: HistoryRow[]; tasks: Task[]; /** What was only on the mind. Split off for the screens; stored beside the tasks. */ thoughts?: Task[]; days: Day[]; sessions: Session[]; modules: ModuleRow[]; offers: OfferRow[]; basics: Basic[]; prefs: Prefs; courses: Course[]; assessments: Assessment[]; events: EventRow[]; voice: VoiceRow[]; checkins: CheckIn[]; meds: Med[]; doses: Dose[]; results: LabResult[]; questions: Question[]; accounts: Account[]; entries: Entry[]; bills: Bill[]; pots: Pot[]; wishes: Wish[]; items: Item[]; cards: Card[]; ticks: Tick[]; drafts: Draft[]; files: FileRow[] }
