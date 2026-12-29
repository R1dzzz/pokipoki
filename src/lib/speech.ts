// Listening uses the Japanese voice already on the device (no audio downloads).
export const canSpeak = () => 'speechSynthesis' in window
export function hasJapaneseVoice() {
  const v = canSpeak() ? speechSynthesis.getVoices() : []
  return v.length === 0 || v.some((x) => x.lang.toLowerCase().startsWith('ja'))
}
export function speak(text: string, rate = 0.9) {
  if (!canSpeak()) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text.replace(/[～〜（）()]/g, ''))
  u.lang = 'ja-JP'
  u.rate = rate
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('ja'))
  if (voice) u.voice = voice
  speechSynthesis.speak(u)
}
