// "How we figure this" (#method): the glossary, then docs/methodology.md itself, rendered at build
// time so the page and the document can't drift apart (CLAUDE.md "Open method").
import { marked } from 'marked'
import { useMemo } from 'react'
import source from '../../../docs/methodology.md?raw'
import { GLOSSARY } from '../glossary'
import { jumpTo } from '../jump'
import type { Meta } from '../types'

const REPO = 'https://github.com/willfisher27/NYC-Neighborhood-Building'

export default function Method({ meta }: { meta: Meta }) {
  // our own document, so its HTML is trusted; drop the top "# Methodology" (the page has its own h1)
  // and push headings down one level to sit under the section's h2
  const html = useMemo(() => {
    const body = source.replace(/^# .*\n/, '')
    const out = marked.parse(body, { async: false, gfm: true }) as string
    return out.replace(/<(\/?)h([2-4])/g, (_, slash: string, n: string) => `<${slash}h${Number(n) + 1}`)
  }, [])
  const terms = Object.entries(GLOSSARY).sort((a, b) => a[1].term.localeCompare(b[1].term))

  return (
    <>
      <section aria-labelledby="method-intro-h">
        <h2 id="method-intro-h">The short version</h2>
        <p>
          Every lot in the city has a zoning limit on how much <strong>floor area</strong> can be built on it. We add up
          what is built and what is allowed, lot by lot, from City Planning's public data, and show the difference as
          room left to build. Then we list the lots that look easiest to build on, what is already on the way, and what
          has been finished since 2010.
        </p>
        <p>
          These are estimates from public records, not a zoning determination or legal advice. The numbers were last
          built on {new Date(meta.built_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}.
        </p>
        <p>
          <a href="#glossary" onClick={(e) => jumpTo(e, 'glossary')}>Words we use</a> ·{' '}
          <a href="#method-full" onClick={(e) => jumpTo(e, 'method-full')}>The full method</a> ·{' '}
          <a href={REPO}>Source code</a>
        </p>
      </section>

      <section id="glossary" aria-labelledby="glossary-h">
        <h2 id="glossary-h">Words we use</h2>
        <dl className="glossary">
          {terms.map(([key, g]) => (
            <div key={key}>
              <dt>{g.term}</dt>
              <dd>{g.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="method-full" aria-labelledby="method-full-h">
        <h2 id="method-full-h">The full method</h2>
        <p className="explain">
          This is the working document the site is built from: exact definitions, field names in the city's datasets,
          and the checks we ran. It is written for people who want to reproduce the numbers, so it is more technical
          than the rest of the site.
        </p>
        <div className="method-doc" dangerouslySetInnerHTML={{ __html: html }} />
      </section>
    </>
  )
}
