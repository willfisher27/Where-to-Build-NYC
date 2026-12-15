# Where to Build NYC

**Live site: https://where-to-build-nyc.vercel.app**

A free public website that shows where New York City has room to build more housing. For every neighborhood and for any address, it answers:

1. **How much room is left?** Zoning sets a limit on how much floor area each lot can hold. We compare that limit with what's actually built, so you can see what share is used up and how much is left.
2. **Where are the easy places to build?** Vacant land, parking lots and low-rise warehouses or stores on lots where housing is allowed.
3. **What's already on the way?** Projects that are filed, permitted or under construction.
4. **What's changing?** Recent and pending rezonings, which change how much can be built.
5. **What's been built?** Homes gained or lost each year since 2010.

It's written for residents, not real estate professionals: every number on screen has a plain-language explanation, a note on what it doesn't show, and its source. Everything comes from free, public NYC Open Data.

> **Not legal advice.** Zoning figures are estimates, not a zoning determination. Check [ZoLa](https://zola.planning.nyc.gov) or a professional before acting on them.

---

## Contents

- [What's on the site](#whats-on-the-site)
- [How the numbers work](#how-the-numbers-work)
- [Data sources](#data-sources)
- [How it's built](#how-its-built)
- [Running it yourself](#running-it-yourself)
- [Keeping the data fresh](#keeping-the-data-fresh)
- [Repository layout](#repository-layout)
- [Docs for going deeper](#docs-for-going-deeper)

---

## What's on the site

### Home page
Three ways in: pick a neighborhood, look up an address, or compare neighborhoods on a map.

### Neighborhood pages (`#BK0101`, for example)
There's a page for each of the city's 2020 Neighborhood Tabulation Areas (NTAs, the City's standard neighborhood boundaries). Sections run in this order:

| Section | What it shows |
|---|---|
| **Room left to build** (summary at the top) | % of the floor area zoning allows that's already built, the unbuilt square footage, the number of underused lots, and a rough range of how many homes that room could hold. |
| **Map** | Every lot shaded by how much of its allowed floor area is built (darker = more room left). Shows whole blocks when zoomed out. Other layers show underused lots and projects that are coming soon. |
| **How much it can grow** | How the % is calculated, the unbuilt floor area, the extra floor area allowed for buildings with affordable homes (City of Yes), and the homes estimate with its assumptions. |
| **Underused lots** | Vacant lots, parking, garages and low-rise warehouses, retail and auto uses where housing is allowed, with counts, acreage and a list. |
| **Coming soon** | Projects filed, under review, permitted or partly finished, plus very recent filings not yet checked by City Planning. Projects with no Buildings Department action in three years are shown apart as stalled and not counted. |
| **Zoning changes** | Approved and pending rezonings, City neighborhood plans, and whether the area is in an Affordable Housing Fast Track district. |
| **Built** | Net homes gained each year since 2010 (new buildings and alterations minus demolitions). |
| **About the data** | Required caveats, sources and data dates. |

### Address lookup (`#lot/<BBL>`)
Type any NYC address to see:
- **That lot:** its zoning, how much floor area is allowed and built, how much room is left (and roughly how many homes that is), landmark or historic-district flags, and whether it's part of a rezoning.
- **Nearby, within ¼, ½ or 1 mile:** room to grow, underused lots, projects coming soon, recent filings and rezonings, on a map and in tables.

### Compare neighborhoods (`#compare`)
A citywide map of every neighborhood, shaded by **% of allowed floor area built** by default. You can switch the shading to underused land, permits per 1,000 homes or homes built per 1,000 homes. Hover a neighborhood for its numbers, or click it to open its page. A **Table** toggle shows the same numbers as a sortable table.

---

## How the numbers work

The full, exact definitions are in [`docs/methodology.md`](docs/methodology.md). The code must match that document, and both change together. In brief:

### % of allowed floor area built (the headline)
- **Allowed** floor area for a lot = maximum residential FAR (floor area ratio) × lot area, from PLUTO. In R6–R8 districts we use whichever building type allows more, including the higher limit on wide streets.
- **Built** floor area = the gross floor area of the buildings on the lot.
- **Capped at 100% per lot.** A building bigger than today's zoning allows (often built under older rules) counts as full, not over-full. Otherwise its extra floor area would hide room left on other lots. Lots that share a zoning lot (found from ACRIS property records) are capped as one site.
- Neighborhood % = Σ built (capped) ÷ Σ allowed, over lots where housing is allowed. Parks, cemeteries, transportation and utility sites, and NYCHA campuses are left out.

### Homes estimate
Floor area isn't homes, so any home count is a **labeled range with its assumption shown**:
- Homes ≈ unbuilt floor area ÷ typical floor area per home.
- "Typical" comes from buildings finished since 2015 with 10+ homes in the same borough. The range runs from the 25th to the 75th percentile of floor area per home (for example, Brooklyn ≈ 806–1,173 sq ft). Staten Island has too few such buildings, so it uses the citywide figure.
- Figures are shown two ways: on underused lots, and "if every lot were built out" (a theoretical ceiling, not a forecast).

### Underused lots
Lots where housing is allowed, 2,000 sq ft or larger, that are vacant, parking, a garage, or a low-rise warehouse, store or auto use built to under 25% of their allowed floor area. Lots that already have a new building in the works are excluded.

### Coming soon and built
- From City Planning's **Housing Database**, counted in net homes (new − demolished), not filings.
- **Recent filings** from DOB NOW fill the gap since the last Housing Database release and are labeled "not yet verified by City Planning."
- Comparisons between neighborhoods are per 1,000 homes in the 2020 Census.

### Things it can't show
Each section on the site has a "What this doesn't show" note. The main ones:
- Real buildings often can't reach the zoning maximum because of height and setback rules.
- Most lots never get rebuilt.
- Unpermitted housing isn't counted.
- Neighborhood (NTA) boundaries are statistical and may not match how residents define their neighborhood.

---

## Data sources

All free and public. Dataset IDs, refresh schedules and quirks are listed in [`docs/data-sources.md`](docs/data-sources.md).

| Data | Publisher | Used for |
|---|---|---|
| Housing Database (project-level and NTA summary) | Dept. of City Planning (DCP) | Built over time, coming soon, homes per 1,000 |
| PLUTO / MapPLUTO | DCP | Zoning, lot size, built floor area, building class, lot map |
| DOB NOW job filings | Dept. of Buildings | Recent filings since the last Housing Database release |
| Zoning Application Portal (ZAP) | DCP | Rezonings |
| ACRIS property records | Dept. of Finance | Lots combined into one zoning lot |
| 2020 NTA boundaries | DCP | Neighborhoods |
| Digital City Map street centerlines | DCP | Wide-street zoning rule |
| NYC Geoclient | NYC API Portal | Turning an address into a lot (BBL) |

---

## How it's built

```
NYC Open Data ──► Python + DuckDB pipeline ──► JSON per neighborhood ──► static React site on Vercel
                                          └──► lot map tiles (PMTiles) ──► Cloudflare R2 ──► map in the browser
```

- **Pipeline** (`pipeline/`): Python and [DuckDB](https://duckdb.org) with its spatial extension.
  - Downloads raw data and assigns every lot to a neighborhood.
  - Computes every metric in `docs/methodology.md`, then writes one small JSON file per neighborhood plus citywide files.
  - Distance math is done in NY State Plane feet (EPSG:2263), not latitude/longitude.
  - Lots are joined by **BBL**, a 10-character borough-block-lot string.
- **Lot map tiles:** [tippecanoe](https://github.com/felt/tippecanoe) turns MapPLUTO lots into a single [PMTiles](https://protomaps.com/docs/pmtiles) file. It's hosted on **Cloudflare R2**, and the browser reads it directly from there.
- **Website** (`web/`): React, Vite and TypeScript.
  - Maps use [MapLibre GL](https://maplibre.org), charts use Recharts.
  - The site is fully static. It has a single small server function, `web/api/geocode.ts`, which keeps the Geoclient key private and doesn't log addresses.
- **Hosting:** the site is on the **Vercel** free Hobby plan, and map tiles are on **Cloudflare R2**. The Hobby plan is non-commercial only, so adding ads or paid features would require a different plan.
  - **If the site's address changes, add the new address to the R2 bucket's CORS policy** (Cloudflare → R2 → bucket → Settings → CORS Policy). R2 only lets the listed addresses read the map tiles, so on a new domain the lot map loads with no coloring while the rest of the page works.
- **Automation:** GitHub Actions rebuilds the data, runs the tests and deploys (see below).

---

## Running it yourself

You need **Python 3.12+** and **Node 22+**.

```sh
git clone https://github.com/willfisher27/Where-to-Build-NYC.git
cd Where-to-Build-NYC
cp .env.example .env   # then fill in what you need (see below)

make install   # Python virtual env + pipeline packages + website packages
make pull      # download the raw data (~250 MB, a few minutes)
make build     # compute all metrics → web/public/data/
make test      # pipeline unit tests, sanity checks, website unit tests
make dev       # open http://localhost:5173
```

Useful pages once it's running: `#BK0101` (Greenpoint), `#compare`, `#lot/3025430050` (2 Java Street).

### Keys (in `.env`, which is never committed)
| Variable | Needed for | Required? |
|---|---|---|
| `SOCRATA_APP_TOKEN` | Faster, unthrottled Open Data downloads | Optional |
| `GEOCLIENT_SUBSCRIPTION_KEY` | Address lookup | Only for address search |
| `R2_*` | Uploading map tiles | Only to rebuild tiles |
| `VERCEL_*` | Deploying | Set in GitHub secrets, not `.env` |

`.env.example` explains where to get each key. In production these live in GitHub and Vercel settings, never in the code.

### Other commands
```sh
make tiles      # rebuild lot map tiles and upload them to R2 (needs tippecanoe + R2 keys); only needed for a new PLUTO release
make acris      # refresh the combined-zoning-lot records from ACRIS
make web-build  # production build of the site into web/dist/
make check      # tests + production build
```

### Tests
- **Pipeline** (`pipeline/tests/`, pytest):
  - Every metric is checked against small hand-computed examples.
  - Sanity checks compare citywide totals with City Planning's published figures and recheck known lots and neighborhoods.
- **Website** (`web/tests/`, Node's built-in test runner): home-count ranges and rounding, and the Compare map's color bins.

---

## Keeping the data fresh

| What | When | How |
|---|---|---|
| Neighborhood data and recent filings | Every Monday, and on every push to `main` | `.github/workflows/deploy.yml` downloads data, builds, tests and deploys to Vercel |
| Combined zoning lots (ACRIS) | 1st of each month | `.github/workflows/refresh-acris.yml` |
| Pull requests | On every PR | `.github/workflows/ci.yml` runs the tests |
| Lot map tiles | When City Planning publishes a new PLUTO release | Update `RELEASES["pluto"]` and the MapPLUTO URL in `pipeline/nychousing/config.py`, then run `make tiles`. Tile filenames are versioned so browsers never mix old and new. |

The current data is the Housing Database 26Q2 and PLUTO 26v3. Each section of the site shows its own source and data date.

---

## Repository layout

```
pipeline/nychousing/
  config.py          dataset URLs and release versions
  download.py        raw downloads + manifest (row counts, pull dates)
  stage.py           cleaning, types, lot → neighborhood assignment
  metrics.py         every metric in docs/methodology.md
  combined_lots.py   ACRIS combined zoning lots
  streets.py         wide-street rule
  zoning_changes.py  rezonings and Fast Track districts
  build.py           writes the JSON the site reads
  tiles.py           lot map tiles (PMTiles) and R2 upload
pipeline/tests/      metric unit tests and sanity checks
web/src/             React app (App.tsx routes; components/ for each section)
web/api/geocode.ts   address lookup function (Vercel)
web/tests/           website unit tests
docs/                methodology, data sources, decisions, field references
data/                raw/ and processed/ (not committed; rebuilt by the pipeline)
```

---

## Docs for going deeper

- [`docs/methodology.md`](docs/methodology.md): the exact definition of every number on the site. This is the source of truth.
- [`docs/data-sources.md`](docs/data-sources.md): every dataset, its ID, its refresh schedule and its known quirks.
- [`docs/decisions.md`](docs/decisions.md): a numbered log of product and technical decisions and the reasons for them.
- [`docs/reference/`](docs/reference/): field-by-field notes on the Housing Database, PLUTO and DOB NOW.

### Scope
This site focuses on neighborhood totals over time, built-vs-allowed capacity and underused land. It deliberately doesn't do filing-by-filing search, alerts or ownership lookups for professionals; [CityTracker](https://citytracker.ai) already covers those.
