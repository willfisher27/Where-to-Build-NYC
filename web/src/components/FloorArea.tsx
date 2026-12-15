// "What is floor area?" (glossary.ts): the idea every figure on the site rests on, with a picture.
// Two buildings with the same floor area on the same size lot: low and wide, or tall and narrow.
const FLOOR = 18
const GROUND = 108

function Building({ x, width, floors }: { x: number; width: number; floors: number }) {
  const top = GROUND - floors * FLOOR
  return (
    <g>
      <rect x={x} y={top} width={width} height={floors * FLOOR} className="fa-bldg" />
      {Array.from({ length: floors - 1 }, (_, i) => (
        <line key={i} x1={x} x2={x + width} y1={top + (i + 1) * FLOOR} y2={top + (i + 1) * FLOOR} className="fa-line" />
      ))}
    </g>
  )
}

export function FloorAreaExplainer() {
  return (
    <details className="floor-area">
      <summary>What does “floor area” mean?</summary>
      <div className="floor-area-body">
        <svg
          viewBox="0 0 340 140"
          role="img"
          aria-label="Two buildings on lots of the same size: one with two floors covering the whole lot, one with four floors covering half the lot. Both have the same floor area, twice the size of the lot."
        >
          <Building x={20} width={130} floors={2} />
          <line x1={12} x2={158} y1={GROUND} y2={GROUND} className="fa-ground" />
          <text x={85} y={126} textAnchor="middle" className="fa-text">2 floors, whole lot</text>
          <Building x={190} width={65} floors={4} />
          <line x1={182} x2={328} y1={GROUND} y2={GROUND} className="fa-ground" />
          <text x={255} y={126} textAnchor="middle" className="fa-text">4 floors, half the lot</text>
        </svg>
        <p>
          <strong>Floor area</strong> is the indoor space on every floor of a building, added together. Zoning caps it
          as a multiple of the lot’s size. Where the cap is 2, a 5,000 sq ft lot can hold 10,000 sq ft of floor area:
          two floors covering the whole lot, or four floors covering half of it. Both buildings in the picture have the
          same floor area.
        </p>
        <p>
          “Room left to build” is the allowed floor area that isn’t built yet. It is space, not a number of homes, and
          other rules (height, yards, lot size) can keep a building below the cap.
        </p>
      </div>
    </details>
  )
}
