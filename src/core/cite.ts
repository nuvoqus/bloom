// Sources in and out: BibTeX, RIS, Crossref and three reference styles. Pure. Nothing is ever made up: a missing detail is left out and named.
import type { Item } from './types.ts'

export interface Source { title: string; fields: Record<string, string> }
const LATEX: Record<string, string> = { '`': '\u0300', "'": '\u0301', '^': '\u0302', '~': '\u0303', '"': '\u0308', '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030c', u: '\u0306', H: '\u030b', k: '\u0328', r: '\u030a' }
const clean = (v: string) => v.replace(/\\([`'^~"=.]|[cvuHkr](?=[\s{]))\s*\{?\\?([A-Za-z])\}?/g, (_, a: string, l: string) => (l + (LATEX[a] ?? '')).normalize('NFC')).replace(/\\ss\b/g, 'ß').replace(/\\o\b/g, 'ø').replace(/\\ae\b/g, 'æ').replace(/\\([&%$#_{}])/g, '$1').replace(/[{}]/g, '').replace(/---?/g, '–').replace(/~/g, ' ').replace(/\s+/g, ' ').trim()
export const cleanDoi = (v: string) => /10\.\d{4,9}\/[^\s"<>]+/i.exec(v)?.[0].replace(/[.,;)]+$/, '').toLowerCase() ?? ''
const BIB: [string, string][] = [['article', 'Journal article'], ['inproceedings', 'Conference paper'], ['conference', 'Conference paper'], ['book', 'Book'], ['incollection', 'Book chapter'], ['inbook', 'Book chapter'], ['phdthesis', 'Thesis'], ['mastersthesis', 'Thesis'], ['techreport', 'Report'], ['online', 'Website'], ['dataset', 'Dataset'], ['misc', 'Other']]
const RIS: [string, string][] = [['JOUR', 'Journal article'], ['CONF', 'Conference paper'], ['CPAPER', 'Conference paper'], ['BOOK', 'Book'], ['CHAP', 'Book chapter'], ['THES', 'Thesis'], ['RPRT', 'Report'], ['ELEC', 'Website'], ['DATA', 'Dataset'], ['GEN', 'Other']]
const REF: Record<string, string> = { 'journal-article': 'Journal article', 'proceedings-article': 'Conference paper', book: 'Book', monograph: 'Book', 'book-chapter': 'Book chapter', dissertation: 'Thesis', report: 'Report', dataset: 'Dataset', 'posted-content': 'Other' }
const person = (n: string) => { const t = n.trim(); if (!t || t.includes(',')) return t; const w = t.split(/\s+/); return w.length < 2 ? t : `${w.at(-1)}, ${w.slice(0, -1).join(' ')}` }
const keep = (f: Record<string, string | undefined>) => Object.fromEntries(Object.entries(f).filter((x): x is [string, string] => !!x[1]))

export function readBibtex(t: string): Source[] {
  const out: Source[] = []; let i = 0
  while (out.length < 2000 && (i = t.indexOf('@', i)) >= 0) {
    const m = /^@(\w+)\s*\{\s*([^,}]*),/.exec(t.slice(i, i + 400)); if (!m || /^(comment|string|preamble)$/i.test(m[1]!)) { i++; continue }
    let p = i + m[0].length; const f: Record<string, string> = {}
    for (;;) {
      const n = /^[\s,]*([\w-]+)\s*=\s*/.exec(t.slice(p, p + 300)); if (!n) break; p += n[0].length; let v = ''
      if (t[p] === '{') { let d = 0; const s = p; do { if (t[p] === '\\') p++; else if (t[p] === '{') d++; else if (t[p] === '}') d--; p++ } while (d > 0 && p < t.length); v = t.slice(s + 1, p - 1) }
      else if (t[p] === '"') { let d = 0; const s = ++p; while (p < t.length && !(t[p] === '"' && d === 0)) { if (t[p] === '\\') p++; else if (t[p] === '{') d++; else if (t[p] === '}') d--; p++ } v = t.slice(s, p++) }
      else { const e = /^[^,}\s]+/.exec(t.slice(p, p + 200)); if (!e) break; v = e[0]; p += v.length }
      f[n[1]!.toLowerCase()] = n[1]!.toLowerCase() === 'author' || n[1]!.toLowerCase() === 'editor' ? v : clean(v)
    }
    i = p; const title = f.title; if (!title) continue
    const people = (f.author ?? f.editor ?? '').split(/\s+and\s+/i).map((x) => (/^\s*\{.*\}\s*$/s.test(x) ? clean(x) : person(clean(x)))).filter((x) => x && x !== 'others').join('; ')
    out.push({ title, fields: keep({ type: BIB.find((x) => x[0] === m[1]!.toLowerCase())?.[1] ?? 'Other', authors: people, year: /\d{4}/.exec(f.year ?? f.date ?? '')?.[0], venue: f.journal ?? f.journaltitle ?? f.booktitle ?? f.publisher ?? f.school ?? f.institution, volume: f.volume, issue: f.number, pages: f.pages, doi: cleanDoi(f.doi ?? ''), url: f.url, abstract: f.abstract }) })
  }
  return out
}
export function readRis(t: string): Source[] {
  const out: Source[] = []; let f: Record<string, string[]> = {}, last = ''
  for (const l of t.replace(/^\ufeff/, '').split(/\r?\n/)) {
    const m = /^([A-Z][A-Z0-9]) {1,2}- ?(.*)$/.exec(l); if (!m) { if (last && l.trim()) f[last]![f[last]!.length - 1] += ` ${l.trim()}`; continue }
    last = m[1]!
    if (last === 'ER') { const g = (...k: string[]) => k.map((x) => f[x]?.[0]?.trim()).find(Boolean), title = g('TI', 'T1'); if (title && out.length < 2000) out.push({ title, fields: keep({ type: RIS.find((x) => x[0] === g('TY'))?.[1] ?? 'Other', authors: [...(f.AU ?? []), ...(f.A1 ?? [])].map((x) => person(x)).filter(Boolean).join('; '), year: /\d{4}/.exec(g('PY', 'Y1', 'DA') ?? '')?.[0], venue: g('JO', 'JF', 'T2', 'JA', 'PB'), volume: g('VL'), issue: g('IS'), pages: [g('SP'), g('EP')].filter(Boolean).join('–'), doi: cleanDoi(g('DO') ?? ''), url: g('UR'), abstract: g('AB', 'N2') }) }); f = {}; last = ''; continue }
    (f[last] ??= []).push(m[2]!)
  }
  return out
}
export const readSources = (t: string) => (/^\s*TY {1,2}- /m.test(t) ? readRis(t) : readBibtex(t))
/** An answer from api.crossref.org/works/{doi}. */
export function fromCrossref(j: unknown): Source | null {
  const m = (j as { message?: Record<string, unknown> })?.message; if (!m) return null
  const s = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''), first = (v: unknown) => (Array.isArray(v) ? s(v[0]) : s(v)), strip = (v: string) => v.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim(), title = strip(first(m.title)); if (!title) return null
  const issued = (m.issued as { 'date-parts'?: number[][] })?.['date-parts']?.[0]?.[0]
  return { title, fields: keep({ type: REF[s(m.type)] ?? 'Other', authors: (Array.isArray(m.author) ? m.author : []).map((a: { family?: string; given?: string; name?: string }) => (a.family ? [a.family, a.given].filter(Boolean).join(', ') : a.name ?? '')).filter(Boolean).join('; '), year: s(issued), venue: strip(first(m['container-title'])) || s(m.publisher), volume: s(m.volume), issue: s(m.issue), pages: s(m.page).replace(/(\d)-(\d)/, '$1–$2'), doi: cleanDoi(s(m.DOI)), url: s(m.URL), abstract: strip(s(m.abstract)) }) }
}
const flat = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '')
export const sameSource = (a: Source, b: { title: string; fields: Record<string, string> }) => (a.fields.doi && b.fields.doi ? a.fields.doi === cleanDoi(b.fields.doi) : flat(a.title) === flat(b.title) && (!a.fields.year || !b.fields.year || a.fields.year === b.fields.year))

// ---- out
const names = (a = '') => a.split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const [family = '', ...g] = x.split(','); return { family: family.trim(), given: g.join(',').trim() } })
const inits = (g: string) => g.split(/[\s.]+/).filter(Boolean).map((x) => x.split('-').map((y) => `${y[0]!.toUpperCase()}.`).join('-')).join(' ')
const stop = (t: string) => (/[.?!]$/.test(t) ? t : `${t}.`)
export type Style = 'APA 7' | 'Harvard' | 'IEEE'
export const STYLES: Style[] = ['APA 7', 'Harvard', 'IEEE']
/** Plain text; the person's own style guide has the last word (italics, capitals and special cases are not done here). */
export function cite(p: Source, style: Style): string {
  const f = p.fields, a = names(f.authors), vol = f.volume ? `${f.volume}${f.issue ? `(${f.issue})` : ''}` : '', doi = f.doi ? `https://doi.org/${cleanDoi(f.doi)}` : f.url ?? '', pages = (f.pages ?? '').replace(/-+/g, '–')
  if (style === 'IEEE') {
    const who = a.map((x) => `${x.given ? `${inits(x.given)} ` : ''}${x.family}`), list = who.length > 6 ? `${who[0]} et al.` : who.length > 2 ? `${who.slice(0, -1).join(', ')}, and ${who.at(-1)}` : who.join(' and ')
    return `${list ? `${list}, ` : ''}“${p.title.replace(/[.,]$/, '')},” ${[f.venue, f.volume && `vol. ${f.volume}`, f.issue && `no. ${f.issue}`, pages && `pp. ${pages}`, f.year, f.doi ? `doi: ${cleanDoi(f.doi)}` : f.url].filter(Boolean).join(', ')}.`
  }
  const one = a.map((x) => (x.given ? `${x.family}, ${inits(x.given)}` : x.family))
  if (style === 'Harvard') return [`${one.length > 3 ? `${one[0]} et al.` : one.length > 1 ? `${one.slice(0, -1).join(', ')} and ${one.at(-1)}` : one[0] ?? p.title} (${f.year ?? 'no date'})`, one.length ? `‘${p.title}’,` : '', f.venue ? `${f.venue}${vol ? `, ${vol}` : ''}${pages ? `, pp. ${pages}` : ''}.` : '', doi ? `Available at: ${doi}.` : ''].filter(Boolean).join(' ')
  const list = one.length > 20 ? `${one.slice(0, 19).join(', ')}, … ${one.at(-1)}` : one.length > 1 ? `${one.slice(0, -1).join(', ')}, & ${one.at(-1)}` : one[0] ?? ''
  return [list ? `${stop(list)} (${f.year ?? 'n.d.'}). ${stop(p.title)}` : `${stop(p.title)} (${f.year ?? 'n.d.'}).`, f.venue ? `${f.venue}${vol ? `, ${vol}` : ''}${pages ? `, ${pages}` : ''}.` : '', doi].filter(Boolean).join(' ')
}
/** For the running text. */
export function inText(p: Source, style: Style): string { const a = names(p.fields.authors).map((x) => x.family), y = p.fields.year ?? 'n.d.', and = style === 'APA 7' ? '&' : 'and'; return style === 'IEEE' ? '[number]' : `(${a.length === 0 ? p.title.split(' ').slice(0, 4).join(' ') : a.length === 1 ? a[0] : a.length === 2 ? `${a[0]} ${and} ${a[1]}` : style === 'Harvard' && a.length === 3 ? `${a[0]}, ${a[1]} and ${a[2]}` : `${a[0]} et al.`}, ${y})` }
export const missing = (p: Source) => ([['authors', 'authors'], ['year', 'year'], ['venue', 'journal or publisher']] as const).filter(([k]) => !p.fields[k]).map(([, l]) => l)
export function toBibtex(list: Source[]): string {
  const used = new Set<string>(), esc = (v: string) => v.replace(/\\/g, '').replace(/([&%$#_])/g, '\\$1').replace(/[{}]/g, '')
  return list.map((p) => { const f = p.fields, type = BIB.find((x) => x[1] === f.type)?.[0] ?? 'misc', base = `${flat(names(f.authors)[0]?.family ?? 'source')}${f.year ?? ''}${flat(p.title.split(/\s+/).find((w) => w.length > 3) ?? 'x')}`; let key = base, n = 1; while (used.has(key)) key = `${base}${String.fromCharCode(96 + ++n)}`; used.add(key)
    const venue = { article: 'journal', inproceedings: 'booktitle', incollection: 'booktitle', phdthesis: 'school', techreport: 'institution' }[type] ?? 'publisher'
    const rows: [string, string | undefined][] = [['title', p.title], ['author', names(f.authors).map((x) => (x.given ? `${x.family}, ${x.given}` : `{${x.family}}`)).join(' and ')], ['year', f.year], [venue, f.venue], ['volume', f.volume], ['number', f.issue], ['pages', f.pages?.replace(/[–-]+/, '--')], ['doi', f.doi], ['url', f.url]]
    return `@${type}{${key},\n${rows.filter((r) => r[1]).map(([k, v]) => `  ${k} = {${k === 'author' ? v!.replace(/([&%$#_])/g, '\\$1') : k === 'url' || k === 'doi' ? v!.replace(/[{}]/g, '') : esc(v!)}}`).join(',\n')}\n}` }).join('\n\n')
}
export const toRis = (list: Source[]) => list.map((p) => { const f = p.fields, [sp, ep] = (f.pages ?? '').split(/[–-]+/), one = (v?: string) => v?.replace(/\s+/g, ' '); return [['TY', RIS.find((x) => x[1] === f.type)?.[0] ?? 'GEN'], ...names(f.authors).map((x) => ['AU', x.given ? `${x.family}, ${x.given}` : x.family]), ['TI', p.title], ['PY', f.year], ['T2', f.venue], ['VL', f.volume], ['IS', f.issue], ['SP', sp], ['EP', ep], ['DO', f.doi], ['UR', f.url], ['AB', f.abstract]].filter((r) => r[1]).map(([k, v]) => `${k}  - ${one(v)}`).concat('ER  - ').join('\r\n') }).join('\r\n\r\n')
export const asSource = (i: Item): Source => ({ title: i.title, fields: i.fields })
