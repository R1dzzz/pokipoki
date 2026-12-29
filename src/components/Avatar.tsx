// All artwork here is original, drawn as small SVGs so nothing has to be downloaded.
type Face = { bg: string; hair: string; eye: string; ears?: 'fox' | 'cat' | 'round' | 'horn'; style: 'spiky' | 'bob' | 'long' | 'short'; extra?: 'flower' | 'mask' | 'snow' | 'cloud' }
const FACES: Record<string, Face> = {
  av_kitsune: { bg: '#3a2113', hair: '#f08a3c', eye: '#7a3b10', ears: 'fox', style: 'spiky' },
  av_neko: { bg: '#1d2233', hair: '#3d4466', eye: '#c6a02c', ears: 'cat', style: 'bob' },
  av_hana: { bg: '#3a1b2a', hair: '#a4475f', eye: '#3f7d5b', style: 'long', extra: 'flower' },
  av_ren: { bg: '#10262a', hair: '#1f5c66', eye: '#2a4b8d', style: 'spiky' },
  av_tanuki: { bg: '#2a2318', hair: '#8a6a43', eye: '#3b2a18', ears: 'round', style: 'short', extra: 'mask' },
  av_yuki: { bg: '#1b2a38', hair: '#dfeaf6', eye: '#4a7fc4', style: 'long', extra: 'snow' },
  av_sora: { bg: '#14304a', hair: '#6fb6e8', eye: '#215a93', style: 'bob', extra: 'cloud' },
  av_oni: { bg: '#2e1414', hair: '#d7433b', eye: '#e0a52a', ears: 'horn', style: 'spiky' },
}

function AnimeFace({ f }: { f: Face }) {
  const hairBack = f.style === 'long' ? 'M20 50C18 20 40 14 50 14s32 6 30 36l4 38H62l-2-20H40l-2 20H16Z'
    : f.style === 'bob' ? 'M20 52C17 24 36 15 50 15s33 9 30 37l1 18-14 4H33l-14-4Z' : 'M23 52C20 25 36 16 50 16s30 9 27 36l-4 12H27Z'
  const fringe = f.style === 'spiky' ? 'M24 50 26 29 33 36 38 21 45 32 54 18 59 32 70 24 70 37 79 36 76 52 66 40 62 48 55 38 47 47 43 37 34 49 31 40Z'
    : f.style === 'short' ? 'M25 47C27 24 42 21 50 21s24 4 25 26c-10-3-16-8-20-13-6 9-17 13-30 13Z'
    : 'M25 52C23 27 40 20 50 20s28 7 25 32c-7-5-11-11-12-18-7 10-20 14-31 13l-3 12Z'
  return (
    <>
      <rect width="100" height="100" fill={f.bg} />
      {f.ears === 'fox' && <path d="M22 40 19 9l22 17ZM78 40l3-31-22 17Z" fill={f.hair} />}
      {f.ears === 'cat' && <path d="M22 38 25 12l19 15ZM78 38l-3-26-19 15Z" fill={f.hair} />}
      {f.ears === 'round' && <><circle cx="27" cy="25" r="10" fill={f.hair} /><circle cx="73" cy="25" r="10" fill={f.hair} /></>}
      <path d={hairBack} fill={f.hair} />
      <path d="M18 100c3-18 17-22 32-22s29 4 32 22Z" fill="#f4f1ea" />
      <path d="m42 78 8 10 8-10Z" fill="#e8b996" />
      <path d="M28 46c0-18 10-24 22-24s22 6 22 24c0 20-13 32-22 32S28 66 28 46Z" fill="#fbd9bd" />
      {f.extra === 'mask' && <path d="M31 50q8-8 16 2-6 10-14 6ZM69 50q-8-8-16 2 6 10 14 6Z" fill="#6b5134" />}
      {[40, 60].map((x) => <g key={x}><ellipse cx={x} cy="54" rx="4.6" ry="6.4" fill="#fff" /><ellipse cx={x} cy="55" rx="3.6" ry="5.4" fill={f.eye} /><circle cx={x + 1.4} cy="52.5" r="1.6" fill="#fff" /><path d={`M${x - 6} 47q6-4 12 0`} stroke="#2a1c18" strokeWidth="1.8" fill="none" strokeLinecap="round" /></g>)}
      <ellipse cx="34" cy="63" rx="4" ry="2.2" fill="#f59a8b" opacity=".55" /><ellipse cx="66" cy="63" rx="4" ry="2.2" fill="#f59a8b" opacity=".55" />
      <path d="M46 67q4 3.5 8 0" stroke="#a5503f" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d={fringe} fill={f.hair} />
      {f.ears === 'horn' && <path d="M35 27 32 8l12 16ZM65 27l3-19-12 16Z" fill="#f2e3c0" />}
      {f.extra === 'flower' && <g transform="translate(70 30)">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-6" rx="4" ry="6" fill="#ffd1dd" transform={`rotate(${a})`} />)}<circle r="3" fill="#f2b630" /></g>}
      {f.extra === 'snow' && <path d="M76 24v12m-5-9 10 6m0-6-10 6" stroke="#bfe3ff" strokeWidth="2" strokeLinecap="round" />}
      {f.extra === 'cloud' && <path d="M66 24a6 6 0 0 1 11-2 5 5 0 0 1 3 9H68a4 4 0 0 1-2-7Z" fill="#fff" />}
    </>
  )
}

const ICONS: Record<string, React.ReactNode> = {
  ic_fuji: <><rect width="100" height="100" fill="#1c2440" /><circle cx="68" cy="30" r="11" fill="#ff7a59" /><path d="M10 80 38 34q4-5 8 0l44 46Z" fill="#6f86c9" /><path d="m38 34q4-5 8 0l11 12-8-3-6 7-6-7-9 3Z" fill="#fff" /></>,
  ic_onigiri: <><rect width="100" height="100" fill="#203022" /><path d="M50 18q8 0 14 11l15 29q9 20-12 22H33q-21-2-12-22l15-29q6-11 14-11Z" fill="#fbfaf4" /><rect x="37" y="60" width="26" height="20" rx="3" fill="#1d2b22" /><circle cx="42" cy="48" r="2.5" fill="#222" /><circle cx="58" cy="48" r="2.5" fill="#222" /><path d="M46 52q4 3 8 0" stroke="#222" strokeWidth="2" fill="none" /></>,
  ic_torii: <><rect width="100" height="100" fill="#2b1714" /><path d="M14 26q36 10 72 0l-2 10q-34 8-68 0ZM24 46h52v7H24ZM29 34h8l-2 48h-8ZM63 34h8l2 48h-8ZM46 38h8v10h-8Z" fill="#ef5a3c" /></>,
  ic_daruma: <><rect width="100" height="100" fill="#2a1a10" /><path d="M50 14c24 0 33 24 33 42 0 20-14 30-33 30S17 76 17 56c0-18 9-42 33-42Z" fill="#d93a2b" /><path d="M50 27c15 0 22 9 22 19s-9 15-22 15-22-5-22-15 7-19 22-19Z" fill="#fbead2" /><circle cx="41" cy="43" r="5" fill="#1b1410" /><circle cx="59" cy="43" r="5" fill="#fff" stroke="#1b1410" strokeWidth="2" /><path d="M40 68v10m10-11v13m10-12v10" stroke="#f2b630" strokeWidth="3" /></>,
}

const ACCESSORIES: Record<string, React.ReactNode> = {
  ac_hachimaki: <><path d="M22 33q28-10 56 0v7q-28-10-56 0Z" fill="#fff" /><circle cx="50" cy="31.5" r="4" fill="#d93a2b" /></>,
  ac_glasses: <g stroke="#15130f" strokeWidth="2.2" fill="none"><circle cx="40" cy="54" r="9" /><circle cx="60" cy="54" r="9" /><path d="M49 53h2" /></g>,
  ac_flower: <g transform="translate(27 30)">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cy="-6" rx="4" ry="6" fill="#fff" transform={`rotate(${a})`} />)}<circle r="3" fill="#f2b630" /></g>,
  ac_crown: <path d="M32 24 29 6l12 9 9-13 9 13 12-9-3 18Z" fill="#ffcf4a" stroke="#a87911" strokeWidth="1.5" />,
}

export default function Avatar({ id, frame, accessory, size = 48 }: { id: string; frame?: string | null; accessory?: string | null; size?: number }) {
  const face = FACES[id]
  return (
    <span className={`avatar ${frame ?? ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {face ? <AnimeFace f={face} /> : ICONS[id] ?? ICONS.ic_fuji}
        {accessory && ACCESSORIES[accessory]}
      </svg>
    </span>
  )
}
