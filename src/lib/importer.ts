// Parses pasted text / TXT / CSV / TSV lines into card rows. Nothing is invented:
// a line without a meaning is reported as skipped.
import { isKana } from './kana'
export type Row = { written: string; reading: string; meaning: string }

export function parseLines(text: string) {
  const rows: Row[] = [], skipped: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\uFEFF/, '').replace(/^\s*\d+\s*[.)]\s*/, '').trim()
    if (!line) continue
    const sep = ['\t', '|', '—', ';', '=', ','].find((s) => line.includes(s))
    const parts = (sep ? line.split(sep) : [line]).map((p) => p.trim().replace(/^"|"$/g, '')).filter(Boolean)
    if (parts.length < 2) { skipped.push(raw); continue }
    const [written, second, ...rest] = parts
    const threeColumns = rest.length > 0 && isKana(second)
    const reading = threeColumns ? second : isKana(written) ? written : ''
    const meaning = threeColumns ? rest.join(', ') : [second, ...rest].join(', ')
    if (written.length > 200 || meaning.length > 500) { skipped.push(raw); continue }
    rows.push({ written, reading, meaning })
  }
  return { rows, skipped }
}

/** Extract text from a PDF, one line per visual row. The library is loaded only when needed. */
export async function pdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  const out: string[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent()
    const lines = new Map<number, { x: number; s: string }[]>()
    for (const item of content.items as { str: string; transform: number[] }[]) {
      if (!item.str.trim()) continue
      const y = Math.round(item.transform[5] / 4)
      if (!lines.has(y)) lines.set(y, [])
      lines.get(y)!.push({ x: item.transform[4], s: item.str })
    }
    out.push(`# halaman ${p}`)
    for (const [, l] of [...lines].sort((a, b) => b[0] - a[0])) out.push(l.sort((a, b) => a.x - b.x).map((i) => i.s).join('\t'))
  }
  return out.join('\n')
}
