const EVENT = 'pp-tour'
export const openTutorial = () => dispatchEvent(new Event(EVENT))
export const onOpenTutorial = (fn: () => void) => { addEventListener(EVENT, fn); return () => removeEventListener(EVENT, fn) }
