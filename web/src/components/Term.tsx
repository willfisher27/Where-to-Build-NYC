import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { GLOSSARY, zoneLabel } from '../glossary'
import type { GlossaryKey } from '../glossary'

const POP_WIDTH = 300

/**
 * A term with its plain-language definition one tap away (glossary.ts). Works with touch,
 * mouse and keyboard: it's a button, Escape or a tap elsewhere closes it.
 */
export function Term({ id, children }: { id: GlossaryKey; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [shift, setShift] = useState(0)
  const wrap = useRef<HTMLSpanElement>(null)
  const popId = useId()
  const g = GLOSSARY[id]

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const toggle = () => {
    if (!open && wrap.current) {
      // keep the box on screen when the term sits near the right edge
      const left = wrap.current.getBoundingClientRect().left
      const width = Math.min(POP_WIDTH, window.innerWidth - 24)
      setShift(Math.min(0, window.innerWidth - 12 - (left + width)))
    }
    setOpen(!open)
  }

  return (
    <span className="term" ref={wrap}>
      <button type="button" className="term-button" aria-expanded={open} aria-controls={open ? popId : undefined} onClick={toggle}>
        {children ?? g.term}
      </button>
      {open && (
        <span className="term-pop" id={popId} role="note" style={{ left: shift }}>
          <strong>{g.term}.</strong> {g.text}{' '}
          <a href="#method">More terms</a>
        </span>
      )}
    </span>
  )
}

/** A zoning district code with a rough plain-language label, e.g. "R6A · medium-density apartment buildings". */
export function Zone({ code, stacked }: { code: string | null | undefined; stacked?: boolean }) {
  if (!code) return <>—</>
  const label = zoneLabel(code)
  if (!label) return <>{code}</>
  return stacked ? (
    <>
      {code}
      <span className="sub">{label}</span>
    </>
  ) : (
    <>
      {code} ({label})
    </>
  )
}
