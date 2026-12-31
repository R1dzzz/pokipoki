// The standard kana table. Katakana is the same table shifted by one Unicode block.
import { toRomaji } from './kana'

const ROWS: [string, string][] = [
  ['a', 'あ い う え お'], ['ka', 'か き く け こ'], ['sa', 'さ し す せ そ'], ['ta', 'た ち つ て と'], ['na', 'な に ぬ ね の'],
  ['ha', 'は ひ ふ へ ほ'], ['ma', 'ま み む め も'], ['ya', 'や ゆ よ'], ['ra', 'ら り る れ ろ'], ['wa', 'わ を ん'],
  ['ga', 'が ぎ ぐ げ ご'], ['za', 'ざ じ ず ぜ ぞ'], ['da', 'だ ぢ づ で ど'], ['ba', 'ば び ぶ べ ぼ'], ['pa', 'ぱ ぴ ぷ ぺ ぽ'],
  ['kya', 'きゃ きゅ きょ しゃ しゅ しょ ちゃ ちゅ ちょ にゃ にゅ にょ ひゃ ひゅ ひょ みゃ みゅ みょ りゃ りゅ りょ'],
  ['gya', 'ぎゃ ぎゅ ぎょ じゃ じゅ じょ びゃ びゅ びょ ぴゃ ぴゅ ぴょ'],
]
export type Script = 'h' | 'k'
export type KanaGroup = { id: string; label: [string, string]; chars: { kana: string; romaji: string }[] }
const katakana = (s: string) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
const label = (id: string): [string, string] =>
  id === 'kya' ? ['Gabungan 1 (kya, sha, cha…)', 'Combos 1'] : id === 'gya' ? ['Gabungan 2 (gya, ja, bya…)', 'Combos 2']
    : ['ga', 'za', 'da', 'ba', 'pa'].includes(id) ? [`Bunyi ${id} (tanda ゛゜)`, `The ${id} sounds`] : [`Baris ${id}`, `The ${id} row`]
export const kanaGroups = (script: Script): KanaGroup[] => ROWS.map(([id, row]) => ({
  id, label: label(id), chars: row.split(' ').map((k) => ({ kana: script === 'h' ? k : katakana(k), romaji: toRomaji(k) })),
}))
export const KANA_TOTAL = ROWS.length * 2
