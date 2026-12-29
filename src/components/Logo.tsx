export function PokiMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="17" y="6" width="34" height="46" rx="8" transform="rotate(11 34 29)" fill="var(--accent)" opacity=".35" />
      <rect x="10" y="9" width="36" height="48" rx="9" transform="rotate(-6 28 33)" fill="var(--accent)" />
      <text x="28" y="44" textAnchor="middle" fontSize="28" fontWeight="800" fill="var(--on-accent)" transform="rotate(-6 28 33)">ぽ</text>
    </svg>
  )
}
/** DYSTANCEE WORKS mark, taken from the studio's own website. */
export function DystanceeMark({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="DYSTANCEE WORKS">
      <rect width="100" height="100" rx="18" fill="#0a0712" />
      <path d="M33 27h15v14ZM32 34l16 10v28Z" fill="#f1f1f4" />
      <path d="m50 30 18-9v5L56 49l4 5-10 23Z" fill="#a1a1aa" />
    </svg>
  )
}
