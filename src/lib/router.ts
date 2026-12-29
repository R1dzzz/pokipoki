import { useSyncExternalStore } from 'react'
// Hash routing: no server rewrites needed and works offline in the installed app.
const subscribe = (cb: () => void) => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb) }
export const useRoute = () => useSyncExternalStore(subscribe, () => location.hash.slice(1) || '/')
export const go = (path: string) => { location.hash = path }
