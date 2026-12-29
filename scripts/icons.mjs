import sharp from 'sharp'
import { writeFileSync } from 'node:fs'
// Regenerate app icons: node scripts/icons.mjs
const mark = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${pad ? 0 : 14}" fill="#0b0c0a"/><g transform="translate(32 32) scale(${pad ? 0.68 : 0.88}) translate(-32 -32)"><rect x="19" y="8" width="34" height="46" rx="8" transform="rotate(11 36 31)" fill="#c6f24e" opacity=".35"/><rect x="11" y="8" width="36" height="48" rx="9" transform="rotate(-6 29 32)" fill="#c6f24e"/><g transform="rotate(-6 29 32)" fill="none" stroke="#10120c" stroke-width="3.6" stroke-linecap="round"><path d="M20 21q-3 12 0 22M27 25h12M27 33h12M35 21v18c0 7-10 6-9 1s9-4 14 3"/><circle cx="42" cy="18" r="2.6" stroke-width="2.4"/></g></g></svg>`
writeFileSync('public/icon.svg', mark(false))
await sharp(Buffer.from(mark(false)), { density: 900 }).resize(192).png().toFile('public/icon-192.png')
await sharp(Buffer.from(mark(false)), { density: 900 }).resize(512).png().toFile('public/icon-512.png')
await sharp(Buffer.from(mark(true)), { density: 900 }).resize(512).png().toFile('public/icon-maskable.png')
