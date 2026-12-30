export const SET_SIZE = 10
// Each trail introduces a mechanic or puts one in the spotlight. Shorter
// precision boards alternate with longer routes, ending in a tougher tenth.
export const TRAILS = [
  { name: 'Pine Hollow', size: 6, holes: 0, springs: 0, doors: 0, ice: 0, period: 0 },
  { name: 'Clockwood', size: 9, holes: 4, springs: 3, doors: 1, ice: 0, period: 5.2 },
  { name: 'Frost Creek', size: 9, holes: 4, springs: 4, doors: 1, ice: 2, period: 4.9 },
  { name: 'Ricochet Ridge', size: 10, holes: 5, springs: 7, doors: 1, ice: 2, period: 4.65 },
  { name: 'Moonrise Mill', size: 10, holes: 5, springs: 5, doors: 3, ice: 2, period: 4.35 },
  { name: 'Glacier Pass', size: 10, holes: 6, springs: 5, doors: 2, ice: 5, period: 4.2 },
  { name: 'Briar Run', size: 11, holes: 8, springs: 6, doors: 2, ice: 3, period: 3.95 },
  { name: 'Storm Valley', size: 11, holes: 7, springs: 7, doors: 3, ice: 4, period: 3.7 },
  { name: 'High Timber', size: 12, holes: 8, springs: 8, doors: 3, ice: 5, period: 3.5 },
  { name: 'Tiltwood Peak', size: 12, holes: 8, springs: 9, doors: 4, ice: 6, period: 3.25 },
]

// Preserve the layout, stars and red holes of previously saved boards.
const originalSizes = [6, 7, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11]
export const LEVELS = Array.from({ length: TRAILS.length * SET_SIZE }, (_, i) => {
  const trail = Math.floor(i / SET_SIZE)
  const slot = i % SET_SIZE
  const base = TRAILS[trail]
  const final = slot === SET_SIZE - 1
  const size = originalSizes[i] ?? base.size + Number([2, 5, 7, 9].includes(slot))
  return {
    size,
    holes:
      i < 12
        ? [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6][i]
        : base.holes + Number(slot >= 4) + Number(final),
    springs:
      trail === 0
        ? [0, 0, 0, 1, 2, 2, 3, 3, 4, 5][slot]
        : base.springs + Number(slot % 3 === 1) + Number(slot >= 6) + Number(final),
    doors: base.doors + Number(trail > 0 && [6, 8, 9].includes(slot)),
    ice: base.ice + (base.ice ? Number(slot >= 3) + Number(slot >= 7) : 0),
    period: base.period ? base.period - slot * 0.04 : 0,
    target: size * (i < 12 ? 2.45 + (i + 1) * 0.17 : 3.85 + 0.255 * trail + 0.074 * slot),
  }
})
