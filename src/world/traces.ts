import type { Quarry, Walker } from './hunt.ts'

// The same trail supplies the visible prints, the snapped twig and the inspection target.
export function trailMarks(site: Quarry['site']) {
  const hoofed = ['stag', 'boar', 'elk'].includes(site.kind)
  const points = []
  for (
    let x = -1;
    x >= site.low && points.length < 30;
    x -= hoofed ? 0.6 : 1.08
  )
    points.push({ x, z: site.z + (points.length % 2 ? -0.1 : 0.1) })
  return points
}
export function inspectTrail(herd: Quarry[]) {
  const trails = herd.map((q) => ({ q, points: trailMarks(q.site) }))
  return (p: Walker) => {
    let closest = 1.15
    let mark
    for (const { q, points } of trails) {
      if (q.away || q.state !== 'live' || Math.abs(p.z - q.site.z) > 1.4)
        continue
      for (const [i, point] of points.entries()) {
        const d = Math.hypot(point.x - p.x, point.z - p.z)
        if (d >= closest) continue
        closest = d
        const dx = q.x - p.x,
          dz = q.z - p.z
        const direction =
          Math.abs(dx) > Math.abs(dz)
            ? dx < 0
              ? 'west'
              : 'east'
            : dz > 0
              ? 'south'
              : 'north'
        const sign =
          i % 5 === 1
            ? 'Freshly snapped twigs'
            : q.site.kind === 'bear' ||
                q.site.kind === 'wolf' ||
                q.site.kind === 'fox'
              ? 'Deep paw prints'
              : q.site.kind === 'hare'
                ? 'Paired prints'
                : 'Split hoofprints'
        mark = {
          ...point,
          name: q.site.name,
          direction: direction[0]!.toUpperCase() + direction.slice(1),
          report:
            q.site.name +
            ' · ' +
            sign +
            ' lead toward the ' +
            direction +
            '.' +
            (q.site.danger ? ' Keep your guard up.' : ''),
        }
      }
    }
    return mark
  }
}
