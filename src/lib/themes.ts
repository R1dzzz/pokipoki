type Colors = [bg: string, surface: string, surface2: string, line: string, text: string, muted: string, accent: string]
export type Theme = { name: string; dark: Colors; light: Colors }

export const THEMES: Record<string, Theme> = {
  sumi: { name: 'Sumi', dark: ['#0b0c0a', '#151713', '#1e211b', '#2b2f26', '#f3f4ee', '#969b8b', '#c6f24e'], light: ['#f4f4ee', '#ffffff', '#ebece3', '#dcded2', '#14160f', '#666b5c', '#8fbf16'] },
  sakura: { name: 'Sakura', dark: ['#140d11', '#20151b', '#2b1c24', '#3b2832', '#fbeef2', '#b297a1', '#ff8fb8'], light: ['#fdf1f4', '#ffffff', '#fae3ea', '#f0cfd9', '#2b1219', '#855f6b', '#e14b7f'] },
  ai: { name: 'Ai', dark: ['#0a0f1c', '#111a2e', '#18233d', '#263354', '#edf1fb', '#93a0bf', '#6ea8ff'], light: ['#eef2fb', '#ffffff', '#e1e8f8', '#ccd7ee', '#0f1a33', '#56627f', '#2f66d0'] },
  matcha: { name: 'Matcha', dark: ['#0b120d', '#131d15', '#1a271d', '#29392c', '#eef6ee', '#92a896', '#8fdc86'], light: ['#f1f7ee', '#ffffff', '#e3efde', '#cfdfc8', '#122016', '#56705b', '#3f8f4a'] },
  yuyake: { name: 'Yūyake', dark: ['#150e0a', '#211711', '#2d1f17', '#402d21', '#fbf0e8', '#b69d8c', '#ff9d4d'], light: ['#fdf3ea', '#ffffff', '#fae5d3', '#efd2ba', '#2b1a0e', '#806350', '#d96a12'] },
  umi: { name: 'Umi', dark: ['#061214', '#0d1d20', '#13282c', '#213d42', '#e8f7f8', '#8aacb0', '#4fd8d0'], light: ['#ebf7f7', '#ffffff', '#d9efef', '#c1dfe0', '#092326', '#4b6f72', '#0f8e8a'] },
  momiji: { name: 'Momiji', dark: ['#130a09', '#1f1110', '#2b1816', '#402320', '#fbecea', '#b59794', '#ff6b4a'], light: ['#fcf0ed', '#ffffff', '#f8dfd9', '#edc8c0', '#2e100b', '#86584f', '#cc3b1d'] },
  fuji: { name: 'Fuji', dark: ['#0f0e18', '#191826', '#222133', '#333149', '#f0eff9', '#9e9bb8', '#a9a4ff'], light: ['#f2f1fa', '#ffffff', '#e7e5f6', '#d5d2ec', '#1a182e', '#625f80', '#5a52c9'] },
  kin: { name: 'Kin', dark: ['#0d0b07', '#17140d', '#211d13', '#38311f', '#f8f1df', '#a89d80', '#e8bd4a'], light: ['#f9f4e6', '#fffdf7', '#f1e8cf', '#e2d5b0', '#241d0a', '#766a47', '#a87b0c'] },
  yozora: { name: 'Yozora (AMOLED)', dark: ['#000000', '#0b0d10', '#14171c', '#232830', '#f2f5f8', '#8b95a3', '#7fe3ff'], light: ['#f3f5f8', '#ffffff', '#e8ecf1', '#d6dce4', '#0e1218', '#5a6472', '#1579a8'] },
}

/** Readable text on top of a solid color. */
export function textOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? '#10120c' : '#ffffff'
}
