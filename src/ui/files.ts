/** Gives the person a file: the share sheet on a phone, a download on a computer. false = they closed the share sheet. */
export async function handOver(name: string, text: string | Blob, type = 'text/plain'): Promise<boolean> {
  const f = new File([text], name, { type })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true } catch (e) { if ((e as Error).name === 'AbortError') return false } }
  const url = URL.createObjectURL(f), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}
/** Opens the phone's own share sheet, or copies the words where there is none. Answers with what to tell the person. */
export async function shareWords(text: string): Promise<string> {
  try { if (navigator.share) { await navigator.share({ text }); return '' } await navigator.clipboard.writeText(text); return 'Copied. Paste it to someone you like.' }
  catch (e) { return (e as Error).name === 'AbortError' ? '' : 'That did not work here. You can copy the words above by hand.' }
}
