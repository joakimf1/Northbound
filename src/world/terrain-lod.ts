// Keep the metre-spaced perimeter even when the adjacent tile is full detail.
export function coarseGrid(span: number) {
  if (span < 2 || span % 2) throw Error('Expected an even tile width')
  const w = span + 1, out: number[] = []
  for (let z = 0; z < span; z += 2) {
    for (let x = 0; x < span; x += 2) {
      const a = z*w+x, b = a+2*w, c = b+2, d = a+2
      if (x && z && x+2 < span && z+2 < span) {
        out.push(a,b,d,d,b,c)
        continue
      }
      const rim = [a]
      if (!x) rim.push(a+w)
      rim.push(b)
      if (z+2 === span) rim.push(b+1)
      rim.push(c)
      if (x+2 === span) rim.push(d+w)
      rim.push(d)
      if (!z) rim.push(a+1)
      for (let i=0; i<rim.length; i++)
        out.push(a+w+1, rim[i]!, rim[(i+1)%rim.length]!)
    }
  }
  return new Uint16Array(out)
}

export function regionRanges(trees: number) {
  return {
    fine: trees + 6,
    floor: trees + 3,
    forest: Math.min(135, trees + 73),
    terrain: trees + 80,
  }
}
