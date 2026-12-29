// Hiragana <-> romaji (Hepburn), used for optional romaji and for typing practice.
const PAIRS = `きゃ kya,きゅ kyu,きょ kyo,しゃ sha,しゅ shu,しょ sho,ちゃ cha,ちゅ chu,ちょ cho,にゃ nya,にゅ nyu,にょ nyo,ひゃ hya,ひゅ hyu,ひょ hyo,みゃ mya,みゅ myu,みょ myo,りゃ rya,りゅ ryu,りょ ryo,ぎゃ gya,ぎゅ gyu,ぎょ gyo,じゃ ja,じゅ ju,じょ jo,びゃ bya,びゅ byu,びょ byo,ぴゃ pya,ぴゅ pyu,ぴょ pyo,
ふぁ fa,ふぃ fi,ふぇ fe,ふぉ fo,てぃ ti,でぃ di,うぃ wi,うぇ we,しぇ she,じぇ je,ちぇ che,
あ a,い i,う u,え e,お o,か ka,き ki,く ku,け ke,こ ko,さ sa,し shi,す su,せ se,そ so,た ta,ち chi,つ tsu,て te,と to,な na,に ni,ぬ nu,ね ne,の no,は ha,ひ hi,ふ fu,へ he,ほ ho,ま ma,み mi,む mu,め me,も mo,や ya,ゆ yu,よ yo,ら ra,り ri,る ru,れ re,ろ ro,わ wa,を wo,ん n,が ga,ぎ gi,ぐ gu,げ ge,ご go,ざ za,じ ji,ず zu,ぜ ze,ぞ zo,だ da,ぢ ji,づ zu,で de,ど do,ば ba,び bi,ぶ bu,べ be,ぼ bo,ぱ pa,ぴ pi,ぷ pu,ぺ pe,ぽ po,ゔ vu`
  .split(/,\s*/).map((p) => p.trim().split(' ') as [string, string])

const K2R = new Map(PAIRS)
const R2K = new Map<string, string>()
for (const [k, r] of PAIRS) if (!R2K.has(r)) R2K.set(r, k)
for (const [r, k] of [['si', 'し'], ['ti', 'ち'], ['tu', 'つ'], ['hu', 'ふ'], ['zi', 'じ'], ['sya', 'しゃ'], ['syu', 'しゅ'], ['syo', 'しょ'], ['tya', 'ちゃ'], ['tyu', 'ちゅ'], ['tyo', 'ちょ'], ['jya', 'じゃ'], ['jyu', 'じゅ'], ['jyo', 'じょ'], ['nn', 'ん']]) R2K.set(r, k)

export const toHiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
export const hasKanji = (s: string) => /[\u3400-\u9fff々]/.test(s)
export const isKana = (s: string) => /^[\u3040-\u30ffー～〜\s()（）/／]+$/.test(s)

export function toRomaji(input: string): string {
  if (!isKana(input)) return ''
  const s = toHiragana(input)
  let out = '', double = false
  for (let i = 0; i < s.length; i++) {
    const two = K2R.get(s.slice(i, i + 2))
    const one = K2R.get(s[i])
    let r: string
    if (two) { r = two; i++ } else if (s[i] === 'っ') { double = true; continue }
    else if (s[i] === 'ー') r = out.slice(-1)
    else r = one ?? s[i]
    if (double && /^[a-z]/.test(r)) r = (r.startsWith('ch') ? 't' : r[0]) + r
    double = false
    out += r
  }
  return out
}

/** Turns romaji typed on a Latin keyboard into hiragana; kana input passes through. */
export function romajiToKana(input: string): string {
  const s = input.toLowerCase().replace(/\s+/g, '')
  let out = ''
  for (let i = 0; i < s.length; ) {
    if (s[i] === 'n' && s[i + 1] === 'n' && /[aiueoy]/.test(s[i + 2] ?? '')) { out += 'ん'; i++; continue }
    if (i + 1 < s.length && s[i] === s[i + 1] && /[bcdfghjkmpqrstvwz]/.test(s[i])) { out += 'っ'; i++; continue }
    if (s.startsWith('tch', i)) { out += 'っ'; i++; continue }
    let len = 3
    while (len > 0 && !R2K.has(s.slice(i, i + len))) len--
    if (len) { out += R2K.get(s.slice(i, i + len)); i += len }
    else if (s[i] === 'n') { out += 'ん'; i += s[i + 1] === "'" ? 2 : 1 }
    else if (s[i] === '-') { out += 'ー'; i++ }
    else { out += s[i]; i++ }
  }
  return out
}

/** Split written/reading into shared kana edges and the part that needs furigana. */
export function furigana(written: string, reading: string) {
  if (!reading || written === reading || !hasKanji(written)) return { pre: written, base: '', ruby: '', post: '' }
  const w = [...written], r = [...reading]
  let a = 0, b = 0
  while (a < w.length && a < r.length && w[a] === r[a] && !hasKanji(w[a])) a++
  while (b < w.length - a && b < r.length - a && w[w.length - 1 - b] === r[r.length - 1 - b] && !hasKanji(w[w.length - 1 - b])) b++
  return { pre: w.slice(0, a).join(''), base: w.slice(a, w.length - b).join(''), ruby: r.slice(a, r.length - b).join(''), post: w.slice(w.length - b).join('') }
}
