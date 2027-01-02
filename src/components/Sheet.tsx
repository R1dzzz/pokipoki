import { useEffect, useRef, type ReactNode } from 'react'

/** Bottom sheet on a native dialog: focus trap and Escape come for free. */
export default function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onClose={(e) => { if (e.target === ref.current) onClose() }} onClick={(e) => { e.stopPropagation(); if (e.target === ref.current) onClose() }}>
      <div className="sheet-body">{children}</div>
    </dialog>
  )
}
