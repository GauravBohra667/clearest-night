import { useId, useRef, type ReactNode } from 'react'

const GAP = 8

/** A word with a short explanation, opened by click, tap or keyboard. */
export function Term({ children, meaning }: { children: ReactNode; meaning: string }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const note = useRef<HTMLSpanElement>(null)

  function place() {
    const anchor = button.current?.getBoundingClientRect()
    const box = note.current
    if (!anchor || !box) return
    const { offsetWidth: width, offsetHeight: height } = box
    const left = Math.max(GAP, Math.min(anchor.left, window.innerWidth - width - GAP))
    const below = anchor.bottom + GAP
    box.style.left = `${left}px`
    box.style.top = `${below + height > window.innerHeight ? anchor.top - height - GAP : below}px`
  }

  return (
    <>
      <button ref={button} type="button" className="term" popoverTarget={id}>
        {children}
      </button>
      <span ref={note} id={id} popover="auto" className="term-note" onToggle={place}>
        {meaning}
      </span>
    </>
  )
}
