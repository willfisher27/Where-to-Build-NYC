import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { Acknowledgements } from './components/Acknowledgements'
import { AddressSearch } from './components/AddressSearch'
import { AddressView } from './components/AddressView'
import { Built } from './components/Built'
import { jumpTo } from './jump'
import { ZoningChanges } from './components/ZoningChanges'
import { Capacity } from './components/Capacity'
import { CityBackdrop } from './components/CityBackdrop'
import { Home } from './components/Home'
import { NeighborhoodPicker } from './components/NeighborhoodPicker'
import { Compare } from './components/Compare'
import { MapErrorBoundary, NeighborhoodMap } from './components/NeighborhoodMap'
import { Pipeline } from './components/Pipeline'
import { RoomSummary } from './components/RoomSummary'
import { Underused } from './components/Underused'
import { dataUrl } from './data'
import type { Meta, Neighborhood, NtaIndexRow } from './types'

// the method page pulls in the markdown renderer, so it loads only when opened
const Method = lazy(() => import('./components/Method'))

const HOME = '' // no hash: the landing page with the three modes
const COMPARE = 'COMPARE'
const METHOD = 'METHOD' // #method: glossary + methodology (docs/methodology.md)
const LAST_NTA = 'lastNta' // localStorage: offered on the home page as "go back to …"
const lastNta = () => {
  try {
    return localStorage.getItem(LAST_NTA)
  } catch {
    return null
  }
}
const LOT = /^LOT\/([1-5]\d{9})$/ // #lot/<BBL>: address lookup (methodology.md §5)

const codeFromHash = () => window.location.hash.replace('#', '').toUpperCase()

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(path)
  if (!r.ok) throw new Error(`${path}: ${r.status}`)
  return r.json() as Promise<T>
}

const jump = jumpTo // section links scroll without replacing the #NTA hash

// "Skip to content": moves focus past the header without touching the hash the app routes on
function skipToMain(e: MouseEvent) {
  e.preventDefault()
  const main = document.getElementById('main')
  main?.focus()
  main?.scrollIntoView()
}
const SkipLink = () => (
  <a className="skip-link" href="#main" onClick={skipToMain}>
    Skip to content
  </a>
)

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null)
  const [index, setIndex] = useState<NtaIndexRow[]>([])
  const [code, setCode] = useState(codeFromHash)
  const [nta, setNta] = useState<Neighborhood | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState<string | null>(null) // a #CODE that isn't a neighborhood
  const firstView = useRef(true)

  useEffect(() => {
    Promise.all([getJson<Meta>(dataUrl('meta.json')), getJson<NtaIndexRow[]>(dataUrl('ntas.json'))])
      .then(([m, i]) => {
        setMeta(m)
        setIndex(i)
      })
      .catch((e) => setError(String(e)))
    const onHash = () => setCode(codeFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
    if (code === HOME || code === COMPARE || code === METHOD || code.startsWith('LOT/')) return
    let live = true
    getJson<Neighborhood>(dataUrl(`nta/${code}.json`))
      .then((d) => {
        if (!live) return
        setNta(d)
        try {
          localStorage.setItem(LAST_NTA, d.code)
        } catch {
          /* private mode: no "go back to" link */
        }
      })
      .catch(() => live && setMissing(code))
    return () => {
      live = false
    }
  }, [code])

  const isCompare = code === COMPARE
  const isMethod = code === METHOD
  const lotBbl = LOT.exec(code)?.[1] ?? null
  const isLot = code.startsWith('LOT/')
  const isHome = code === HOME
  const isNta = !isHome && !isCompare && !isMethod && !isLot
  // the page for this hash is on screen (not "Loading…")
  const shown = !!meta && !error && (!isNta || nta?.code === code) ? code : null

  // After moving to another page, put keyboard and screen-reader focus on its heading.
  // Not on the first page view, so the browser's own starting point is left alone.
  useEffect(() => {
    if (shown == null) return
    if (firstView.current) {
      firstView.current = false
      return
    }
    const h = document.querySelector('h1')
    if (h) {
      h.setAttribute('tabindex', '-1')
      h.focus({ preventScroll: true })
    }
  }, [shown])

  if (error)
    return (
      <main className="page">
        <p role="alert">Something went wrong loading the data. {error}</p>
      </main>
    )
  if (isLot && !lotBbl)
    return (
      <main className="page">
        <p role="alert">
          That link doesn't point to a tax lot. <a href="#">Go to the home page</a>.
        </p>
      </main>
    )
  if (isNta && missing === code)
    return (
      <main className="page">
        <p role="alert">
          We couldn't find a neighborhood for this link. <a href="#">Go to the home page</a> or{' '}
          <a href="#compare">pick a neighborhood on the map</a>.
        </p>
      </main>
    )
  if (!meta || (isNta && nta?.code !== code))
    return (
      <main className="page">
        <CityBackdrop />
        <p aria-live="polite">Loading…</p>
      </main>
    )

  if (isHome)
    return (
      <>
        <SkipLink />
        <CityBackdrop />
        <Home index={index} lastNta={lastNta()} />
        <div className="page">
          <Acknowledgements meta={meta} />
        </div>
      </>
    )

  const mode = lotBbl
    ? 'Look up an address'
    : isMethod
      ? 'How we figure this'
      : isCompare
        ? 'Compare neighborhoods'
        : 'Explore a neighborhood'
  return (
    <>
      <SkipLink />
      <CityBackdrop />
      <header className="site-header">
        <div className="page">
          <nav className="crumbs" aria-label="Breadcrumb">
            <a href="#">← Where to Build NYC</a>
            <span aria-current="page">{mode}</span>
          </nav>
          <h1>
            {lotBbl ? 'Near an address' : isMethod ? 'How we figure this' : isCompare || !nta ? 'Compare neighborhoods' : nta.name}
            {isNta && nta && <span className="borough">{nta.borough}</span>}
            {isNta && nta?.zoning_changes.fast_track && (
              <a className="badge badge-link" href="#zoning" onClick={(e) => jump(e, 'zoning')}>
                Affordable Housing Fast Track
              </a>
            )}
          </h1>
          {isNta && <NeighborhoodPicker index={index} value={code} />}
          {lotBbl && <AddressSearch label="Look up another address" />}
          {isNta && (
            <nav className="jump" aria-label="Sections">
              <a href="#capacity" onClick={(e) => jump(e, 'capacity')}>How much it can grow</a>
              <a href="#underused" onClick={(e) => jump(e, 'underused')}>Underused lots</a>
              <a href="#pipeline" onClick={(e) => jump(e, 'pipeline')}>Coming soon</a>
              <a href="#zoning" onClick={(e) => jump(e, 'zoning')}>Zoning changes</a>
              <a href="#built" onClick={(e) => jump(e, 'built')}>Built</a>
              <a href="#about" onClick={(e) => jump(e, 'about')}>About the data</a>
            </nav>
          )}
        </div>
      </header>
      <main className="page" id="main" tabIndex={-1}>
        {lotBbl ? (
          <AddressView key={lotBbl} bbl={lotBbl} meta={meta} index={index} />
        ) : isMethod ? (
          <Suspense fallback={<p aria-live="polite">Loading…</p>}>
            <Method meta={meta} />
          </Suspense>
        ) : isCompare || !nta ? (
          <Compare index={index} meta={meta} />
        ) : (
          <>
            {/* capacity first: room to grow, then underused lots, then what's coming (D27) */}
            <RoomSummary n={nta} meta={meta} index={index} />
            <MapErrorBoundary key={nta.code}>
              <NeighborhoodMap n={nta} tiles={meta.tiles} />
            </MapErrorBoundary>
            <Capacity n={nta} meta={meta} index={index} citywidePct={meta.citywide.pct_built_std} />
            <Underused n={nta} meta={meta} />
            <Pipeline n={nta} meta={meta} />
            <ZoningChanges n={nta} meta={meta} />
            <Built n={nta} meta={meta} />
          </>
        )}
      </main>
      <div className="page">
        <Acknowledgements meta={meta} />
      </div>
    </>
  )
}
