// Finds one tiny first step, on the device, from the words the person wrote.
// Each rule is a ladder: normal, smaller, smallest. A step is one physical action, under 2 minutes, 15 words at most.
// Rules never add facts. If nothing fits with confidence the answer is 'manual', and the person writes their own.
import type { ShrinkResult } from './types.ts'
import { checkText } from '../safety/index.ts'
import { readDate } from './split.ts'

const OPEN = 'Just open it. Nothing else.'
const STAND = 'Just stand up. Nothing else.'
const PHONE = 'Just pick up your phone. Nothing else.'
const PAPER = 'Just pick up a pen. Nothing else.'
const KITCHEN = 'Just walk to the kitchen. Nothing else.'
const DESK = 'Just sit down where you work. Nothing else.'

type Ladder = [string, string, string]
type Make = Ladder | ((m: RegExpMatchArray) => Ladder | null)

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** The person's own noun, ready to sit inside a sentence: "my slides about X" gives "the slides". */
function thing(raw: string | undefined, max = 4): string | null {
  let s = (raw ?? '').replace(/["“”]/g, '').replace(/\s*\(.*?\)/g, '').trim()
  s = s.replace(/^(?:up|out|on|off|for|to|of|at|with|about|into|through|over)\s+/i, '').replace(/^(?:all|some|any|more|both|a few|a bit of|a couple of)\s+(?:of\s+)?(?:the\s+|my\s+)?/i, '')
  const det = s.match(/^(?:my|our|the|a|an|this|that|these|those)\s+/i)
  if (det) s = s.slice(det[0].length)
  const named = !det && /^\p{Lu}\p{Ll}/u.test(s)
  // "Thinking Fast and Slow" is one name; "slides and notes" is not.
  s = s.split(named ? /\s+(?:for|by|before|about|with|to|from|because|on|in|at|and|or)\s+(?!\p{Lu})|\s*[,:;–(]\s*/u : /\s+(?:for|by|before|about|with|to|from|because|so|if|when|until|on|in|at|and|or|that|which|using|after)\s+|\s*[,:;–]\s*|\s+-\s+/i)[0]!.trim().replace(/[.!?]+$/, '')
  const n = s.split(/\s+/).length
  if (!s || n > (named ? 6 : max) || s.length > 40 || /^(?:it|them|stuff|things?|something|everything|this|that)$/i.test(s)) return null
  if (/^(?:chapters?|pages?|sections?|units?|weeks?|lectures?|parts?|questions?|lessons?|modules?|articles?)\s+[\divxlc]+/i.test(s)) return s.charAt(0).toLowerCase() + s.slice(1)
  // A name or title: "Thinking Fast", "Dune"
  if (named && /(?:^|\s)\p{Lu}[^\s]*$/u.test(s) || /^\p{Lu}\p{Ll}+['’]s\s/u.test(s)) return s
  return `the ${s}`
}
const ROLE = /^(?:dentist|doctor|gp|bank|landlord|plumber|electrician|school|clinic|hospital|vet|office|garage|mechanic|embassy|insurance|pharmacy|optician|supervisor|professor|boss|manager|team|client|council|library|therapist|hairdresser|barber|agent|tutor|lecturer)\b/i
/** A person or place as you would say it: "my landlord" gives "your landlord", "dentist" gives "the dentist". */
function who(raw: string | undefined): string | null {
  let s = (raw ?? '').trim().split(/\s+(?:about|for|to|by|before|on|re|regarding|that|if|and|with|from|because|at)\s+|\s*[,:;(–]\s*|\s+back$/i)[0]!.replace(/[.!?]+$/, '').trim()
  s = s.replace(/^(?:back\s+)?(?:to|with)\s+/i, '').replace(/^back\s+/i, '')
  if (!s || s.split(/\s+/).length > 4 || s.length > 40 || /^(?:it|them|him|her|people|someone|everyone|back)$/i.test(s)) return null
  if (/^(?:my|our)\s/i.test(s)) return s.replace(/^(?:my|our)/i, 'your')
  if (/^(?:the|a|an)\s/i.test(s)) return s.replace(/^\w+/, 'the')
  return ROLE.test(s) ? `the ${s.charAt(0).toLowerCase()}${s.slice(1)}` : s
}
const file = (first: (o: string) => string, second = (o: string) => `Open ${o} and look at the first line.`) => (o: string | null): Ladder =>
  o ? [first(o), second(o), OPEN] : [first('it'), 'Open it and look at the first line.', OPEN]
/** A file-like thing named in capture group n */
const doc = (first: (o: string) => string, n = 1, second?: (o: string) => string): Make => (m) => (OTHER_VERB.test(m[n]!) ? null : file(first, second)(thing(m[n])))
/** "Discuss report" is not a report called "discuss report" */
const OTHER_VERB = /^(?:submit|send|discuss|share|hand|print|present|deliver|publish|request|get|buy|ask|call|chase|collect|find|check|read|delete|move|cancel|return|sell|stop|avoid|burn|lose|open|close|download|order|receive|show|give)\s/i

const GO = '(?:(?:start|finish|do|complete|continue|get|begin|sort|work on|make|prepare|prep|create|build|design|finali[sz]e|put together|catch up on|go to|go for|have|take)\\s+)?'
const DET = '(?:(?:the|my|our|a|an|some|this|that)\\s+)?'
const r = (p: string) => new RegExp(`^${p}`, 'i')
const callSteps = (p: string | null): Ladder => [p ? `Find the number for ${p}.` : 'Find the number.', 'Open your contacts. Nothing else.', PHONE]

const RULES: [RegExp, Make][] = [
  // ---- Messages and people
  [/^(?:reply|respond|answer|write back|get back)\b(?:\s+to)?\s*(.*)$/i, (m) =>
    /\b(?:text|whatsapp|chat|sms|dm|messages?)\b/i.test(m[1]!) ? ["Open the chat and type only 'Hello'.", 'Open the chat. Nothing else.', PHONE]
      : /\bquestions?\b/i.test(m[1]!) ? ['Open the questions and read only the first one.', 'Open the questions and look at one for ten seconds.', OPEN]
      : /\b(?:phone|door)\b/i.test(m[1]!) ? null : ["Open the email and type only 'Hello'.", 'Open the email. Nothing else.', DESK]],
  [/^(?:clear|sort|clean|tidy|empty|check|organi[sz]e|go through|do|process)\b.*\b(?:inbox|e-?mails?)\b/i, ['Open your inbox and delete one email.', 'Open your inbox and read one subject line.', OPEN]],
  [/^(?:e-?mail)\s+(.+)$/i, ["Open a new email and type only 'Hello'.", 'Open a new email. Nothing else.', DESK]],
  [/^(?:write|send|draft)\s+(?:an?|the|my)?\s*(?:\w+\s+)?e-?mail\b/i, ["Open a new email and type only 'Hello'.", 'Open a new email. Nothing else.', DESK]],
  [/^(?:text|message|whatsapp|dm)\s+(.+)$/i, (m) => { const p = who(m[1]); return [p ? `Open the chat with ${p} and type only 'Hi'.` : "Open the chat and type only 'Hi'.", 'Open the chat. Nothing else.', PHONE] }],
  [/^(?:call|phone|ring|telephone|make a (?:phone )?call to|give)\s+(.+?)(?:\s+a (?:call|ring))?$/i, (m) => /^give/i.test(m[0]) && !/ (?:call|ring)$/i.test(m[0]) ? null : callSteps(who(m[1]))],
  [/^(?:ask|tell|thank|apologi[sz]e to|talk to|speak (?:to|with)|remind|congratulate|check in (?:with|on)|catch up with)\s+(.+)$/i, (m) => {
    const p = who(m[1]); return [p ? `Write one line you want to say to ${p}.` : 'Write one line you want to say.', 'Write only the first word you want to say.', PAPER]
  }],
  [/^(?:contact|follow up with|chase(?: up)?|get in touch with)\s+(.+)$/i, (m) => { const p = who(m[1]); return [p ? `Find the number or email for ${p}.` : 'Find the number or email.', 'Open your contacts. Nothing else.', PHONE] }],
  [/^(?:meet|visit|see|hang out with|spend time with)\s+(.+)$/i, (m) => { const p = who(m[1]); return p ? [`Write down one day you could see ${p}.`, 'Look at one day in your calendar.', PHONE] : null }],

  // ---- Bookings, money, papers
  [/^(?:book|schedule|arrange|reserve|make)\s+(?:.*\b)?(?:appointment|check-?up|dentist|doctor|gp|haircut|therap\w+|optician|vet|vaccin\w+|physio)\b.*$/i, (m) => {
    const p = m[0].match(/\b(dentist|doctor|gp|therapist|optician|vet|physio)\b/i)?.[1]
    return callSteps(p ? `the ${p.toLowerCase() === 'gp' ? 'GP' : p.toLowerCase()}` : 'the appointment')
  }],
  [r(`${GO}${DET}(?:dentist|doctor|gp|optician|haircut)(?:\\s+(?:appointment|visit|check-?up))?$`), ['Look up the appointment in your calendar or messages.', 'Open your calendar. Nothing else.', PHONE]],
  [/^(?:book|buy|find|look for|compare)\s+(?:.*\b)?(flights?|hotels?|trains?|bus|tickets?|airbnb|accommodation|holiday|trip)\b/i, (m) => [`Write down one date for the ${m[1]!.toLowerCase()}.`, 'Look at one month in your calendar.', PHONE]],
  [/^(?:book|schedule|arrange|reserve)\s+(?!(?:report|review|club)\b)(.+)$/i, ['Write down one day that suits you.', 'Look at one day in your calendar.', PHONE]],
  [/^(?:cancel|unsubscribe from)\s+(.+)$/i, (m) => { const o = thing(m[1]); return [o ? `Search your email for one message about ${o}.` : 'Search your email for one message about it.', 'Open your inbox. Nothing else.', PHONE] }],
  [r(`(?:do|file|sort(?: out)?|finish|start|submit|pay|prepare|complete)?\\s*${DET}(?:\\w+\\s+)?tax(?:es| returns?)?\\b`), ['Put one tax letter on the table.', 'Touch one tax letter. Leave it closed.', STAND]],
  [/^(?:renew|replace|get|apply for|collect|update|find)\s+(?:(?:my|the|a|an)\s+)?(?:new\s+)?((?:\w+\s+)?(?:passport|visa|licen[cs]e|permit|id|id card|residence card|insurance))\b/i, (m) => { const o = m[1]!.replace(/^(?:my|the|a|new)\s+/i, ''); return [`Put the papers for the ${o} on the table.`, `Put one paper for the ${o} on the table.`, STAND] }],
  [/^(?:pay|settle|sort(?: out)?)\s+(.+)$/i, (m) => {
    const o = thing(m[1]); if (/^sort/i.test(m[0]) && !/\b(?:bills?|rent|fees?|invoices?|fine|debt|loan|subscription)\b/i.test(m[1]!)) return null
    return /^(?:back\s|\p{Lu}\p{Ll}+(?:\s+back)?$)/u.test(m[1]!) ? ['Write down the amount you want to pay.', 'Open your banking app. Nothing else.', PHONE]
      : [o ? `Write down the amount for ${o}.` : 'Write down the amount.', o ? `Find one message or letter about ${o}.` : 'Find one message or letter about it.', PHONE]
  }],
  [r(`${GO}${DET}((?:\\w+\\s+)?(?:bills?|rent))$`), (m) => [`Write down the amount for ${thing(m[1]) ?? 'the bill'}.`, 'Find one message or letter about it.', PHONE]],
  [/^(?:submit|send|do|file|claim|sort(?: out)?|scan|organi[sz]e|log)?\s*(?:(?:my|the)\s+)?(?:\w+\s+)?(?:expenses?|receipts?|reimbursement)\b/i, ['Put one receipt on the table.', 'Find one receipt.', STAND]],
  [r(`(?:do|make|plan|review|check|sort(?: out)?|update|start|track|set|look at)?\\s*${DET}(?:(?:monthly|weekly|household|family|personal)\\s+)?(?:budget|finances|spending|savings|money)\\b`), ['Write down one thing you spent money on this week.', 'Write one number on a piece of paper.', PAPER]],
  [/^(?:fill (?:in|out)|complete|do|finish|sign|submit|start)\s+(?:(?:the|my|an?|this)\s+)?((?:[\w-]+\s+){0,3}(?:forms?|applications?|paperwork|registration|survey|contract|documents?))\b/i, (m) =>
    /^sign/i.test(m[0]) ? file((o) => `Open ${o} and find the place to sign.`)(thing(m[1])) : file((o) => `Open ${o} and fill in only your name.`)(thing(m[1]))],
  [/^apply\s+(?:for|to)\s+(.+)$/i, ['Open the application and fill in only your name.', 'Open the application and read the first line.', OPEN]],
  [/^register\s+(?:for|to|at)\s+(.+)$/i, ['Open the registration page and fill in only your name.', 'Open the registration page and read one line.', OPEN]],

  // ---- Study
  [/^(?:revise|study|prepare|prep|cram|review|get ready|learn|do revision)\b\s*(?:for\s+)?(?:(?:the|my|an?|our)\s+)?(.*?)\s*\b(?:exams?|test|quiz(?:zes)?|midterms?|finals?)\b/i, (m) => study(m[1])],
  [/^(?:revise|study|cram)\b\s*(?:for\s+)?(.*)$/i, (m) => study(m[1])],
  [r(`${GO}${DET}(?:([\\w ]+?)\\s+)?(?:exam|midterm|quiz|revision)(?:\\s+(?:prep|revision|preparation))?$`), (m) => study(m[1])],
  [/^(?:make|write|do|review|create|go through)\s+(?:.*\b)?flash\s?cards?\b/i, ['Write one flashcard.', 'Write one word on a card.', PAPER]],
  [/^(?:learn|practi[sc]e|study)\s+(?:(?:my|some)\s+)?(french|spanish|german|swahili|kiswahili|kinyarwanda|arabic|mandarin|chinese|japanese|korean|italian|portuguese|english|hindi|amharic|vocab(?:ulary)?)\b/i, (m) => { const l = upper(m[1]!.toLowerCase()); return /^Vocab/.test(l) ? ['Say one new word out loud.', 'Read one new word.', 'Just take one breath. Nothing else.'] : [`Say one ${l} word out loud.`, `Read one ${l} word.`, 'Just take one breath. Nothing else.'] }],
  [/^(?:practi[sc]e|play|learn)\s+(?:(?:the|my)\s+)?(guitar|piano|violin|drums|keyboard|ukulele|flute|saxophone|trumpet)\b/i, (m) => [`Play one note on the ${m[1]!.toLowerCase()}.`, `Touch the ${m[1]!.toLowerCase()}.`, STAND]],
  [/^(?:practi[sc]e|rehearse)\s+(?:.*\b)?(?:presentation|speech|talk|pitch|slides|lines)\b/i, ['Say the first sentence out loud.', 'Say the first word out loud.', STAND]],
  [r(`${GO}${DET}((?:[\\w-]+\\s+){0,3}(?:problem sets?|psets?|homework|assignments?|exercises|worksheets?|problems|coursework|lab))(?:\\s+(?:\\d+|[a-z]))?(?:\\s+(?:for|on|about|due)\\s.*)?$`), (m) => {
    const o = /\bhomework|coursework\b/i.test(m[1]!) || m[1] ? thing(m[1]) : null
    return file((x) => `Open ${x} and copy out the first question.`, (x) => `Open ${x} and read only the first question.`)(o)
  }],
  [/^(?:do|solve|answer|finish|start|work on)\s+((?:the\s+)?(?:questions?|problems?|exercises?)\b.*)$/i, ['Copy out the first question by hand.', 'Read only the first question.', OPEN]],
  [/^(?:watch|listen to|catch up on|finish|start|do|review)\s+(?:.*\b)?(lectures?|videos?|recordings?|webinar|tutorials?|podcast|course|talk)(?:\s+(?:\d+|(?:on|about|for|from|by|in)\s.*))?$/i, (m) => { const w = m[1]!.toLowerCase().replace(/s$/, ''); return [`Open the ${w} and play the first minute.`, `Open the ${w} and play ten seconds.`, OPEN] }],
  [/^(?:go to|attend|join)\s+(?:(?:the|my|a)\s+)?(?:[\w-]+\s+){0,2}(?:class|lecture|seminar|lab|meeting|office hours|library|campus|office|work|church|mosque)\b/i, ['Put your bag by the door.', 'Put your keys in your pocket.', STAND]],
  [/^(?:read|finish reading|start reading|skim)\s*(.*)$/i, (m) => file((o) => `Open ${o} and read only the first sentence.`, (o) => `Open ${o} and read only the title.`)(thing(m[1]))],
  [/^(?:annotate|summari[sz]e|take notes on|make notes on)\s+(.+)$/i, doc((o) => `Open ${o} and underline one sentence.`)],

  // ---- Data and code: before writing and cleaning, which share their verbs
  [/^(?:clean(?: up)?|analy[sz]e|explore|prepare|process|look at|label|plot|visuali[sz]e|import|collect)\s+(?:.*\b)?(data ?sets?|data|results|numbers|spreadsheet|survey responses|logs)\b.*$/i, (m) => file((o) => `Open ${o} and read only the first row.`, (o) => `Open ${o} and read one column name.`)(`the ${m[1]!.toLowerCase()}`)],
  [/^(?:train|run|evaluate|tune|test)\s+(?:.*\b)?(model|experiments?|notebook|simulations?|tests?|scripts?|code|quer(?:y|ies))\b/i, doc((o) => `Open ${o} and read only the first line.`, 1, (o) => `Open ${o} and look at it for ten seconds.`)],
  [/^(?:fix|debug|solve|investigate)\s+(?:.*\b)?(?:bugs?|errors?|issues?|code|scripts?|build|tests?|app|website|crash|login|api)\b/i, ['Open the code and write one line describing the problem.', 'Open the code and read one line.', OPEN]],
  [/^(?:debug|refactor|deploy|implement|program|code)\b/i, ['Open the code and write one comment about what comes next.', 'Open the code and read one line.', OPEN]],
  [/^(?:write|finish|start|work on|do|build|update|add|review|continue|test)\s+(?:.*\b)?(?:code|coding|script|function|api|unit tests|feature|backend|frontend|algorithm|sql|query|pull request|app)\b/i, ['Open the code and write one comment about what comes next.', 'Open the code and read one line.', OPEN]],
  [/^(?:coding|programming)\b/i, ['Open the code and write one comment about what comes next.', 'Open the code and read one line.', OPEN]],

  // ---- Documents
  [/^(?:submit|upload|hand in|turn in|email in)\s+(.+)$/i, doc((o) => `Open ${o} and check only the title.`, 1, (o) => `Find ${o} on your device.`)],
  [/^(?:write|send|sign|make)\s+(?:.*\b)?(?:card|postcard|thank you note)s?\b/i, ['Put the card and a pen on the table.', 'Pick up the card.', PAPER]],
  [r(`(?:finish|make|start|do|create|prepare|prep|write|update|work on|build|design|draft|complete|polish|edit)?\\s*${DET}((?:[\\w-]+\\s+){0,3}(?:slides|slide deck|deck|presentation|powerpoint|pitch deck))\\b`), doc((o) => `Open ${o} and write only the title.`, 1, (o) => `Open ${o} and look at the first one.`.replace(/(deck|presentation|powerpoint) and look at the first one/i, '$1 and look at the first slide'))],
  [/^(?:update|write|finish|fix|edit|polish|work on|do|make|send|start|tailor)\s+(?:(?:my|the|a)\s+)?(cv|resume|résumé|portfolio|linkedin(?: profile)?)\b/i, (m) => { const o = `the ${/^cv$/i.test(m[1]!) ? 'CV' : m[1]!.replace(/^linkedin/i, 'LinkedIn')}`; return [`Open ${o} and change one line.`, `Open ${o} and read the top line.`, OPEN] }],
  [/^(?:proofread|edit|revise|polish|correct|format)\s+(.+)$/i, doc((o) => `Open ${o} and fix one sentence.`, 1, (o) => `Open ${o} and read one sentence.`)],
  [/^(?:mark|grade)\s+(.+)$/i, doc((o) => `Open ${o} and read only the first one.`, 1, (o) => `Open ${o} and read one line.`)],
  [/^(?:review|check|go through|look over|look at|read through|give feedback on)\s+(.+)$/i, (m) => (/\b(?:car|oil|tyres?|tires?|weather|post|mail|house|oven|on)\b/i.test(m[1]!) ? null : file((o) => `Open ${o} and read only the first line.`, (o) => `Open ${o} and read only the title.`)(thing(m[1])))],
  [/^(?:write|draft)\s+(?:(?:a|my|the)\s+)?(?:to-?\s?do\s+|shopping\s+|packing\s+)?list\b/i, ['Write one thing on the list.', "Write the word 'List' on a page.", PAPER]],
  [/^(?:write in|write|do|start|fill in)?\s*(?:(?:my|the|a|in my)\s+)?(?:journal|diary|journaling|gratitude)\b/i, ["Write today's date on a blank page.", 'Open the journal to a blank page.', PAPER]],
  [/^(?:write|draft|outline|translate|transcribe|compose)\s+(?:up\s+)?(.+)$/i, (m) => file((o) => `Open ${o} and write one messy sentence.`, (o) => `Open ${o} and write only the title.`)(thing(m[1]))],
  [r(`${GO}${DET}((?:[\\w-]+\\s+){0,3}(?:essay|report|paper|dissertation|thesis|proposal|article|blog(?: post)?|cover letter|personal statement|case study|literature review|reflection|chapter|abstract|memo|write-?up|draft|statement|newsletter|documentation|manuscript|script))(?:\\s+\\d+)?(?:\\s+(?:for|on|about|due|in|to|with)\\s.*)?$`), doc((o) => `Open ${o} and write one messy sentence.`, 1, (o) => `Open ${o} and write only the title.`)],
  [/^(?:print|scan|photocopy)\s+(.+)$/i, (m) => { const o = thing(m[1]) ?? 'it'; return /^print/i.test(m[0]) ? [`Open ${o} on your screen, ready to print.`, `Find ${o} on your device.`, STAND] : [`Put ${o} on the table.`, `Find ${o}.`, STAND] }],

  // ---- Errands
  [/^(?:post|mail|send|drop off|return|give back|take back|ship)\s+(?:back\s+)?((?:.*\b)?(?:parcels?|packages?|letters?|books?|keys?|shoes|clothes|library books?|order|box(?:es)?|laptop|jacket|dress|gift|present|charger|equipment|tools?)\b.*)$/i, (m) => { const o = thing(m[1]) ?? 'it'; return [`Put ${o} by the front door.`, `Pick up ${o}.`.replace('Pick up it', 'Pick it up'), STAND] }],
  [/^(?:send|share|forward)\s+(.+)$/i, (m) => file((o) => `Open ${o} and check the first line.`, (o) => `Find ${o} on your device.`)(thing(m[1]))],
  [/^(?:buy|order|get|choose|find|pick)\s+(?:.*\b)?(?:gifts?|presents?)\b/i, ['Write down one gift idea.', 'Write down only the name of the person.', PAPER]],
  [r(`(?:do|get|buy|order|go|start|pick up)?\\s*(?:to\\s+)?${DET}(?:(?:weekly|food|grocery)\\s+)?(?:groceries|grocery shopping|food shopping|shopping|grocery run|supermarket|market)\\b`), ['Write down one thing you need to buy.', 'Look inside the fridge for ten seconds.', STAND]],
  [/^(?:pick up|collect|fetch|drop off|drop)\s+(.+)$/i, ['Put your keys and bag by the door.', 'Find your keys.', STAND]],
  [/^(?:buy|order|purchase|shop for|get)\s+(?!(?:up|out|to|ready|dressed|started|back|better|over|rid|on|off|in|some (?:rest|sleep|air|fresh)|sleep|rest|enough|fit|married|a job|the bus|exercise|more|into|my life|fresh)\b)(.+)$/i, (m) => { const o = m[1]!.replace(/^(?:some|a|an|the|my|new)\s+/i, '').split(/\s+(?:for|from|at|on|to|before)\s+/i)[0]!; return o.split(/\s+/).length <= 6 && o.length <= 45 ? [`Write '${o.replace(/['"]/g, '')}' at the top of a list.`, 'Put a pen and paper on the table.', PAPER] : ['Write the first thing you need on a list.', 'Put a pen and paper on the table.', PAPER] }],
  [/^(?:run|do|go on|finish)\s+(?:(?:some|my|the)\s+)?errands\b/i, ['Write down one errand.', 'Put your keys by the door.', STAND]],

  // ---- Home
  [/^(?:do|wash|finish|start|clear|load|unload|empty|run)?\s*(?:up\s+)?(?:(?:the|my|some)\s+)?(?:dirty\s+)?(?:dishes|washing[ -]up|dishwasher|plates|pots|pans|cups)\b|^wash up\b/i, (m) => /unload|empty/i.test(m[0]) ? ['Put three cups away.', 'Put one cup away.', KITCHEN] : ['Put three cups in the sink.', 'Put one cup in the sink.', KITCHEN]],
  [/^(?:fold|put away|iron|hang(?: up| out)?)\s+(?:.*\b)?(?:laundry|clothes|washing|shirts?)\b/i, (m) => /^iron/i.test(m[0]) ? ['Put one shirt on the ironing board.', 'Pick up one shirt.', STAND] : /^hang/i.test(m[0]) ? ['Hang up one piece of clothing.', 'Pick up one piece of clothing.', STAND] : /^put/i.test(m[0]) ? ['Put away one piece of clothing.', 'Pick up one piece of clothing.', STAND] : ['Fold one piece of clothing.', 'Pick up one piece of clothing.', STAND]],
  [/^(?:do|wash|start|finish|sort)?\s*(?:(?:the|my|some)\s+)?(?:laundry|clothes|washing|sheets|towels|uniform)\b/i, ['Put five dirty things in one pile.', 'Pick up one piece of clothing.', STAND]],
  [/^(?:take out|empty|do|take|put out)\s+(?:(?:the|my)\s+)?(?:rubbish|trash|bins?|garbage|recycling)\b/i, ['Tie the bin bag closed.', 'Put one thing in the bin.', STAND]],
  [/^(?:make|change)\s+(?:(?:the|my)\s+)?(?:bed|bedding|bed sheets|sheets)\b/i, ['Put the pillows in place.', 'Straighten one pillow.', STAND]],
  [/^(?:vacuum|hoover|mop|sweep)\b/i, (m) => { const w = m[0].toLowerCase(), t = w === 'sweep' ? 'broom' : w; return [`Put the ${t} in the middle of the room.`, `Touch the ${t}.`, STAND] }],
  [/^(?:clean|tidy|declutter|organi[sz]e|sort|clear|scrub|wipe|dust|wash|empty)\b\s*(?:up|out|through|down)?\s*(.*)$/i, (m) => tidyUp(m[1]!)],
  [/^(?:water|feed)\s+(?:(?:the|my)\s+)?(plants?|garden|flowers|cat|dog|fish|chickens|pets?|birds?)\b/i, (m) => /^water/i.test(m[0]) ? ['Fill one cup with water for the plants.', 'Pick up one cup.', STAND] : [`Put the food next to the ${m[1]!.toLowerCase()}'s bowl.`, 'Pick up the bowl.', STAND]],
  [/^(?:do|weed|start|work in|work on)\s+(?:(?:the|some|my)\s+)?(?:garden(?:ing)?|weeding|yard)\b/i, ['Pull out one weed.', 'Look at the garden for ten seconds.', STAND]],
  [/^(?:cook|make|prepare|prep|bake|start|do)\s+(?:.*\b)?(?:dinner|lunch|breakfast|supper|food|meals?|meal prep|cake|bread|soup|pasta|rice|stew|ugali|packed lunch)\b|^(?:cook|bake|meal prep)\b/i, ['Put one ingredient on the counter.', 'Open the fridge and look inside.', KITCHEN]],
  [/^(?:eat|have)\s+(?:.*\b)?(?:breakfast|lunch|dinner|food|something|a snack|a meal)\b/i, ['Put one plate on the table.', 'Open the fridge and look inside.', KITCHEN]],
  [/^(?:pack|unpack)\b\s*(.*)$/i, (m) => /^unpack/i.test(m[0]) ? ['Take one thing out of the bag.', 'Open the bag.', STAND] : /\blunch\b/i.test(m[1]!) ? ['Put one lunch box on the counter.', 'Open the fridge and look inside.', KITCHEN] : ['Put one empty bag on the bed.', 'Put one pair of socks on the bed.', STAND]],
  [/^(?:fix|repair|mend|replace|hang|assemble|install|paint|put up)\s+(.+)$/i, (m) => /\b(?:sleep|app|software|update|website|schedule|relationship|life)\b/i.test(m[1]!) ? null : (() => { const o = thing(m[1]); return [o ? `Take one photo of ${o}.` : 'Take one photo of it.', o ? `Look at ${o} for ten seconds.` : 'Look at it for ten seconds.', STAND] as Ladder })()],
  [/^(?:back ?up|charge|set up|update)\s+(?:(?:the|my)\s+)?((?:new\s+)?(?:phone|laptop|computer|ipad|tablet|watch|printer|headphones))\b/i, (m) => [`Put the ${m[1]!.toLowerCase()} on the table and plug it in.`.replace(' and plug it in', ', next to its charger'), `Pick up the ${m[1]!.toLowerCase()}.`, STAND]],

  // ---- Wellbeing
  [/^(?:walk|take)\s+(?:(?:the|my)\s+)?dog\b/i, ["Put the dog's lead by the door.", 'Put on one shoe.', STAND]],
  [r('(?:go\\s+(?:for|on|out for)\\s+|take\\s+|do\\s+|have\\s+)?(?:an?\\s+|my\\s+)?(?:(?:\\w+|\\d+\\s*(?:min|minutes?|minute|km|k)|\\d+[- ]minute)\\s+)?(?:walk|run|jog|hike|walking|running|jogging|bike ride|cycle)(?:\\s+(?:outside|around|in|to|for|after|with|\\d).*)?$'), ['Put on your shoes.', 'Put your shoes next to you.', STAND]],
  [/^go\s+(?:walking|running|jogging|cycling|outside|out)\b|^get\s+(?:some\s+)?(?:fresh\s+)?air\b/i, ['Put on your shoes.', 'Put your shoes next to you.', STAND]],
  [r(`${GO}(?:to\\s+)?${DET}(?:\\w+\\s+)?(?:gym|workout|exercise|work ?out|weights|training|football|basketball|tennis|swim(?:ming)?|dance class)\\b`), (m) => /swim/i.test(m[0]) ? ['Put your swimming things in a bag.', 'Pick up one towel.', STAND] : ['Put on your workout shoes.', 'Put your shoes next to you.', STAND]],
  [r(`${GO}${DET}(?:\\w+\\s+)?(?:yoga|stretch(?:es|ing)?|pilates|physio(?: exercises)?)\\b`), ['Stand up and stretch both arms once.', 'Roll your shoulders once.', STAND]],
  [/^(?:sleep|go to (?:bed|sleep)|get (?:some |more |enough )?sleep|get to bed|be in bed|bedtime|bed|have an early night|early night|fix (?:my )?sleep)\b/i, ['Put your phone on charge, away from the bed.', 'Turn off one light.', 'Just sit on the bed. Nothing else.']],
  [/^(?:drink|have)\s+(?:.*\b)?water\b|^(?:hydrate|water)$/i, ['Fill one glass with water.', 'Put one glass by the tap.', STAND]],
  [/^(?:shower|(?:take|have)\s+(?:a\s+)?(?:shower|bath)|bathe|wash (?:my\s+)?hair)\b/i, ['Put one towel in the bathroom.', 'Pick up one towel.', STAND]],
  [/^(?:brush|floss)\b.*\bteeth\b|^floss\b/i, ['Put toothpaste on the brush.', 'Pick up the toothbrush.', STAND]],
  [/^(?:get\s+(?:up|out of bed)|wake up)\b/i, ['Put both feet on the floor.', 'Sit up in bed.', 'Just move one foot. Nothing else.']],
  [/^(?:get dressed|get ready)\b/i, ['Put on one sock.', 'Put your clothes on the bed.', STAND]],
  [/^(?:meditate|meditation|breathe|do (?:some )?(?:breathing|meditation)|breathing)\b/i, ['Sit down and take one slow breath.', 'Put both feet flat on the floor.', 'Just take one breath. Nothing else.']],
  [/^(?:rest|relax|take a (?:break|nap|rest)|nap|unwind|get (?:some )?rest)\b/i, ['Put your phone face down and sit back.', 'Put your phone face down.', 'Just take one breath. Nothing else.']],

  // ---- Thinking work
  [/^(?:prepare|prep|get ready|plan)\s+(?:for\s+)?(?:.*\b)?(?:interview|meeting|call|1:1|one-to-one|standup|workshop|seminar|discussion|appointment)\b/i, ['Write down one question you want to ask.', 'Write down one word about it.', PAPER]],
  [r(`${GO}${DET}(?:\\w+\\s+)?(?:meeting|interview|call)\\s+with\\s+(.+)$`), (m) => { const p = who(m[1]); return [p ? `Write one line you want to say to ${p}.` : 'Write one line you want to say.', 'Write only the first word you want to say.', PAPER] }],
  [/^(?:plan|brainstorm|think (?:about|of|through)|decide(?: on)?|organi[sz]e|outline|choose|figure out|come up with|work out)\s+(.+)$/i, (m) => { const o = thing(m[1]); return [o ? `Write down one idea for ${o}.` : 'Write down one idea.', 'Write down one word.', PAPER] }],
  [/^(?:research|look up|look into|find out(?: about)?|google|search(?: for)?|investigate|explore|learn(?: about| how to| to)?|look for|find)\s+(.+)$/i, (m) => /^find\b(?! out)/i.test(m[0]) && /^(?:my|the)\s+(?:keys?|wallet|phone|glasses|charger)/i.test(m[1]!) ? ['Look in one bag or pocket.', 'Look at the table for ten seconds.', STAND] : ['Type one question about it into a search box.', 'Write down one question about it.', PAPER]],
  [/^(?:update|change|add to|complete|finali[sz]e)\s+(?:(?:the|my|our)\s+)?((?:[\w-]+\s+){0,3}(?:spreadsheet|sheet|document|doc|page|website|notes|roadmap|tracker|plan|schedule|calendar|minutes|board|timesheet|agenda|roster|backlog|invoice|profile|wiki))\b/i, doc((o) => `Open ${o} and change one line.`)],
  [/^(?:do|finish|send|create|make|prepare|submit|start)\s+(?:(?:the|my|an?)\s+)?((?:[\w-]+\s+){0,3}(?:invoices?|spreadsheet|timesheet|agenda|schedule|roadmap|minutes|quote|plan|poster|flyer|logo|website|wireframes?|diagram|prototype))\b/i, doc((o) => `Open ${o} and write only the title.`)],
  [r(`(?:finish|start|do|work on|continue|begin|make progress on|get going (?:on|with)|move forward (?:on|with))\\s+${DET}((?:[\\w-]+\\s+){0,3}(?:project|capstone|prototype|research|experiment|case|module|course))\\b`), (m) => { const o = thing(m[1]) ?? 'the project'; return [`Write one line about what ${o} needs next.`, `Write only the name of ${o} on a page.`, PAPER] }],
  [r(`${DET}((?:[\\w-]+\\s+){0,3}(?:project|capstone))$`), (m) => { const o = thing(m[1]) ?? 'the project'; return [`Write one line about what ${o} needs next.`, `Write only the name of ${o} on a page.`, PAPER] }],
]

function study(raw?: string): Ladder {
  const s = (raw ?? '').replace(/^(?:for|the|my|an?|our|some)\s+/i, '').replace(/\s+(?:for|by|with|in)\s.*$/i, '').trim()
  const o = s && s.split(/\s+/).length <= 3 && !/^(?:it|final|hard|more|next|big|mock)$/i.test(s) ? `the ${s} notes` : 'your notes'
  return [`Open ${o} and read only one heading.`, `Put ${o} in front of you.`, DESK]
}
function tidyUp(o: string): Ladder | null {
  const has = (p: string) => new RegExp(`\\b(?:${p})\\b`, 'i').test(o)
  if (has('kitchen')) return ['Put three cups in the sink.', 'Put one cup in the sink.', KITCHEN]
  if (has('fridge|freezer')) return ['Take one old thing out of the fridge.', 'Open the fridge and look inside.', KITCHEN]
  if (has('bathroom|toilet|shower|bath|sink')) return ['Wipe the sink once.', 'Put one cloth by the sink.', STAND]
  if (has('desk|desktop|table|workspace|study')) return has('desktop') ? ['Delete one file you no longer need.', 'Look at one file name.', DESK] : ['Take one thing off the desk.'.replace('desk', has('table') ? 'table' : 'desk'), 'Touch one thing you want to move.', STAND]
  if (has('wardrobe|closet|clothes|drawers?')) return ['Put three pieces of clothing on the bed.', 'Put one piece of clothing on the bed.', STAND]
  if (has('files?|photos?|downloads|folders?|drive|notes|bookmarks|apps|pictures')) return ['Open the folder and delete one file.', 'Open the folder and read one file name.', OPEN]
  if (has('papers?|paperwork|documents?|post|mail|letters')) return ['Put one piece of paper in the bin.', 'Pick up one piece of paper.', STAND]
  if (has('car')) return ['Take one piece of rubbish out of the car.', 'Put the car keys by the door.', STAND]
  if (has('windows?|mirrors?|floors?|oven|stove|shoes')) { const w = o.match(/\b(windows?|mirrors?|floors?|oven|stove|shoes)\b/i)![1]!.toLowerCase(); return [`Put one cloth next to the ${w}.`, 'Pick up one cloth.', STAND] }
  if (!o || has('room|bedroom|living room|lounge|house|flat|apartment|home|hall|hallway|garage|place|shed|balcony|dorm|office')) return ['Pick up five things from the floor.', 'Pick up one thing from the floor.', STAND]
  return null
}

const LEADIN = /^(?:(?:i\s+)?(?:really\s+|still\s+)?(?:need|have|want|ought|got|try|remember|manage)\s+to\s+|i\s+(?:must|should|gotta)\s+|(?:must|should|gotta|please|finally|actually|quickly|just|try to|try and|don['’]?t forget to|time to|be sure to|make sure to|make sure i|let me|start to|begin to)\s+)+/i
const ING: Record<string, string> = { reading: 'read', writing: 'write', cleaning: 'clean', studying: 'study', revising: 'revise', cooking: 'cook', packing: 'pack', planning: 'plan', tidying: 'tidy', editing: 'edit', drafting: 'draft', applying: 'apply', packaging: 'pack' }

function plain(title: string): string {
  let s = title.normalize('NFKC').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim()
  s = readDate(s).title.replace(LEADIN, '').trim()
  // "start writing the report", "finish cleaning the kitchen"
  const m = s.match(/^(?:(?:start|finish|continue|begin|keep)\s+)?(\w+ing)\b/i), v = m && ING[m[1]!.toLowerCase()]
  if (m && v) s = v + s.slice(m[0].length)
  return s.replace(/\s+(?:by|on|before|asap|now|soon|this week|next week|this weekend|this month|again|already|today|properly)$/i, '').replace(/[.!?]+$/, '')
}
function ladderFor(title: string): Ladder | null {
  // A capital at the start is only the start of a sentence, unless it is an acronym or a language.
  const s = plain(title).replace(/^\p{Lu}(?=\p{Ll})(?!(?:rench|nglish|panish|erman|wahili)\b)/u, (c) => c.toLowerCase())
  // Health decisions are not ours to break down. The person can write their own step.
  if (/\b(?:meds?|medicines?|medication|pills?|tablets?|dose|prescription|insulin|inhaler|injection)\b/i.test(s)) return null
  for (const [re, make] of RULES) {
    const m = s.match(re); if (!m) continue
    const l = typeof make === 'function' ? make(m) : make
    if (l) return l.map((x) => x.split(/\s+/).length > 15 ? OPEN : x) as Ladder
  }
  return null
}

const same = (a: string, b: string) => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === b.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const ENDS = [OPEN, STAND, PHONE, PAPER, KITCHEN, DESK]
/** Something smaller than a step we did not write ourselves. */
function smallerThan(prev: string): string | null {
  const s = prev.trim().replace(/[.!]+$/, '')
  if (/^just\b/i.test(s) || /nothing else$/i.test(s)) return /^(?:just )?open\b/i.test(s) ? DESK : null
  if (/^(?:open|read|write|type|edit|fix|check|click|copy|look at)\b/i.test(s)) {
    const first = s.split(/\s*(?:,|\band\b|\bthen\b)\s*/i)[0]!
    return /^open\b/i.test(first) && first !== s && first.split(/\s+/).length < 12 ? `${upper(first)}. Nothing else.` : /^(?:write|copy)\b/i.test(s) ? PAPER : OPEN
  }
  if (/^(?:call|phone|text|message|ring|find the number)\b/i.test(s)) return PHONE
  return /^(?:put|pick|take|get|wash|clean|go|walk|stand|move|fold|wipe|fill|find|bring|tidy|throw|turn|hang|stretch)\b/i.test(s) ? STAND : null
}

export function shrink(title: string, size: 'normal' | 'smaller', previous?: string, tiny = false): ShrinkResult {
  const kinds = [checkText(title), checkText(previous ?? '')]
  if (kinds.includes('crisis')) return { result: 'help' }
  if (kinds.includes('medical')) return { result: 'medical' }
  const l = ladderFor(title), step = (s: string, i: number): ShrinkResult => ({ result: 'step', step: s, minutes: i === 0 ? 2 : 1 })
  if (size === 'normal') return l ? step(l[tiny ? 1 : 0], tiny ? 1 : 0) : { result: 'manual' }
  if (!previous?.trim()) return l ? step(l[1], 1) : { result: 'manual' }
  const at = l ? l.findIndex((x) => same(x, previous)) : -1
  if (l && at >= 0) { const n = Math.min(at + 1, 2); return step(l[n as 0 | 1 | 2], n) }
  if (ENDS.some((x) => same(x, previous))) return step(previous.trim(), 2)     // already as small as it gets
  const own = smallerThan(previous)
  return own ? step(own, 2) : l ? step(l[2], 2) : { result: 'manual' }
}
