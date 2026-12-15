import type { NtaIndexRow } from '../types'
import { AddressSearch } from './AddressSearch'
import { NeighborhoodPicker } from './NeighborhoodPicker'

// Landing page: one card per mode, each with what it shows and how to start.
export function Home({ index, lastNta }: { index: NtaIndexRow[]; lastNta: string | null }) {
  const n = index.filter((r) => !r.non_residential).length
  const last = index.find((r) => r.code === lastNta)
  return (
    <main className="page home" id="main" tabIndex={-1}>
      <div className="hero">
        <h1>Where to Build NYC</h1>
        <p className="hero-lede">
          Where New York has room to build: how much of the floor area zoning allows is already built, where the vacant
          and underused lots are, and what's on the way.
        </p>
      </div>
      <div className="mode-cards">
        <section className="mode-card" aria-labelledby="mode-nta">
          <h2 id="mode-nta">Explore a neighborhood</h2>
          <p>
            Pick one of {n} neighborhoods to see how much room its zoning leaves, lot by lot on a map, and roughly how
            many homes that could be. Then its vacant and underused lots, what's permitted or under construction,
            recent rezonings, and homes finished since 2010.
          </p>
          <NeighborhoodPicker index={index} value="" />
          {last && (
            <p className="mode-alt">
              or go back to <a href={`#${last.code}`}>{last.name}</a>
            </p>
          )}
        </section>
        <section className="mode-card" aria-labelledby="mode-near">
          <h2 id="mode-near">Look up an address</h2>
          <p>
            Type an NYC address to see what zoning allows on that lot and how much of it is built, how much room is left
            nearby, the underused lots close by, and what's under construction or planned.
          </p>
          <AddressSearch label="Address" />
        </section>
        <section className="mode-card" aria-labelledby="mode-compare">
          <h2 id="mode-compare">Compare neighborhoods</h2>
          <p>
            See every neighborhood on one map, shaded by how much of its allowed floor area is built, or by underused
            land, homes permitted or homes built. Switch to a sortable table any time.
          </p>
          <a className="mode-button" href="#compare">
            See the map →
          </a>
        </section>
      </div>
    </main>
  )
}
