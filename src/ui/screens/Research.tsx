'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { asSource, cite, cleanDoi, fromCrossref, readSources, type Source, STYLES, toBibtex, toRis, type Style } from '../../core/cite.ts'
import { linked, toCsv } from '../../core/items.ts'
import { ymd } from '../../core/dates.ts'
import type { Item } from '../../core/types.ts'
import { run, useBloom } from '../ctx.tsx'
import { handOver } from '../files.ts'
import { Choice, Field, Fold } from '../parts.tsx'
import { nameOf } from './Space.tsx'

const MATRIX: [string, string][] = [['design', 'Design'], ['sample', 'Sample'], ['finding', 'Main finding'], ['strong', 'Strengths'], ['weak', 'Limits'], ['trust', 'Trust']]

/** Details from Crossref, or words on why not. Only the DOI ever leaves the device, and only on a tap. */
export async function lookUp(text: string): Promise<Source | string> {
  const d = cleanDoi(text); if (!d) return 'That is not a DOI.'
  try {
    const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(d)}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15_000) })
    return (r.ok ? fromCrossref(await r.json()) : null) ?? (r.status === 404 ? 'Crossref does not know that DOI. Check it, or add the source by hand.' : 'Crossref could not answer just now. Try later, or add it by hand.')
  } catch { return 'No answer. You may be offline. You can add the source by hand.' }
}
/** Bringing sources in and taking references out. Only the DOI ever leaves the device, and only on a tap. */
export function ResearchTools() {
  const { snap, open } = useBloom(), papers = snap.items.filter((i) => i.kind === 'paper'), used = papers.filter((p) => p.state !== 'out'), [doi, setDoi] = useState(''), [text, setText] = useState(''), [said, say] = useState(''), [busy, wait] = useState(false), [style, setStyle] = useState<Style>('APA 7')
  const take = async (t: string) => { const list = readSources(t); if (!list.length) { say('No sources found in that. Bloom reads BibTeX and RIS.'); return } if (await run(act.addSources(list))) { setText(''); say('') } }
  const look = async () => {
    if (!cleanDoi(doi)) { say('A DOI starts with 10. and has a slash, like 10.1000/xyz123'); return }
    wait(true); say('Looking'); const r = await lookUp(doi); wait(false); if (typeof r === 'string') { say(r); return }
    if (await run(act.addSources([r]))) { setDoi(''); say('Check the details against the paper itself.') }
  }
  const sorted = [...used].sort((a, b) => cite(asSource(a), 'APA 7').localeCompare(cite(asSource(b), 'APA 7'))), day = ymd()
  const rows = sorted.map((p) => [cite(asSource(p), 'APA 7'), ...MATRIX.map(([k]) => p.fields[k] ?? ''), linked(p, snap.items).filter((x) => x.kind === 'claim').map(nameOf).join('; ')])
  const bare = snap.items.filter((c) => c.kind === 'claim' && c.state !== 'dropped' && !linked(c, snap.items).some((x) => x.kind === 'paper'))
  return (
    <>
      <Fold title="Bring sources in">
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void look() }}><Field label="From a DOI"><input className="field" value={doi} maxLength={300} placeholder="10.1145/3502222" autoCapitalize="off" onChange={(e) => setDoi(e.target.value)} /></Field><button className="btn btn-soft self-start" disabled={busy || !doi.trim()}>Look it up</button><p className="text-[15px] text-soft">This sends only the DOI to Crossref, a free public library service. Nothing else leaves this device.</p></form>
        <label className="btn btn-soft inline-flex cursor-pointer items-center self-start focus-within:outline-3 focus-within:outline-offset-2">Open a .bib or .ris file<input type="file" accept=".bib,.ris,.txt" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then(take) }} /></label>
        <Field label="Or paste BibTeX or RIS"><textarea className="field max-h-60" rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        {text.trim() && <button className="btn btn-main self-start" onClick={() => void take(text)}>Add these</button>}
        {said && <p role="status">{said}</p>}
      </Fold>
      {papers.length > 0 && <Fold title="Compare and export">
        {used.length > 0 && <div className="overflow-x-auto rounded-2xl" tabIndex={0} role="region" aria-label="Comparison table"><table className="w-max text-left text-[15px]"><thead><tr><th className="sticky left-0 min-w-36 bg-card p-2 align-bottom">Source</th>{MATRIX.map(([k, l]) => <th key={k} className="p-2 align-bottom">{l}</th>)}</tr></thead>
          <tbody>{sorted.map((p: Item) => <tr key={p.id} className="border-t border-rest"><th scope="row" className="sticky left-0 bg-card p-1 align-top font-normal"><button className="min-h-11 max-w-36 text-left break-words underline underline-offset-4" onClick={() => open({ kind: 'item', id: p.id })}>{nameOf(p)}</button></th>{MATRIX.map(([k]) => <td key={k} className="max-w-52 p-2 align-top break-words whitespace-pre-wrap">{p.fields[k] || <span className="text-soft">Not noted</span>}</td>)}</tr>)}</tbody></table></div>}
        {bare.length > 0 && <p>{bare.length === 1 ? 'One claim has' : `${bare.length} claims have`} no source linked yet: {bare.map(nameOf).join('; ')}</p>}
        <Choice label="Reference list" value={style} options={STYLES.map((x) => ({ value: x, label: x }))} onPick={setStyle} />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-soft" onClick={() => void handOver(`references-${day}.txt`, sorted.map((p, n) => `${style === 'IEEE' ? `[${n + 1}] ` : ''}${cite(asSource(p), style)}`).join('\n\n'))}>Save the list</button>
          <button className="btn btn-soft" onClick={() => void handOver(`library-${day}.bib`, toBibtex(sorted.map(asSource)))}>BibTeX</button><button className="btn btn-soft" onClick={() => void handOver(`library-${day}.ris`, toRis(sorted.map(asSource)))}>RIS</button>
          <button className="btn btn-soft" onClick={() => void handOver(`comparison-${day}.csv`, toCsv([['Source', ...MATRIX.map((m) => m[1]), 'Claims'], ...rows]), 'text/csv')}>Table for a spreadsheet</button></div>
        <p className="text-[15px] text-soft">Sources you left out are not included. The lists are plain text, so check them against your university’s guide.</p>
      </Fold>}
    </>
  )
}
