import type { MouseEvent } from 'react'
// In-page links scroll without changing the URL hash, which the app uses for routing
// (#<NTA>, #compare, #lot/<BBL>); a bare #section hash would be read as a neighborhood code.
export function jumpTo(e: MouseEvent, id: string) {
  e.preventDefault()
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
}
