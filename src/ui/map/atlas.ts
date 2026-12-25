// The charts the map panel can show, each made the first time it is opened:
// one sheet for every country and the chart of the known world.
import type { Chart } from '../local-map.ts'
import type { Country, CountryId } from './country.ts'
import type { Area } from './field.ts'
import { countryAt, daysOfSail, worldSource } from './known-world.ts'
import { drawSheet } from './sheet.ts'

export interface Page {
  country(): Country
  home: { name: string; area: Area }
  /** The part of the country one gets about in. */
  lived: Area
}

export function atlas(pages: Readonly<Partial<Record<CountryId, Page>>>) {
  const made = new Map<string, Chart>()
  return (id: CountryId | 'world'): Chart => {
    const drawn = made.get(id)
    if (drawn) return drawn
    let chart: Chart
    if (id === 'world')
      chart = { ...worldSource, name: 'The known world', signs: [], streams: [], roofs: [], lived: worldSource.bounds, length: daysOfSail, opens: countryAt }
    else {
      const page = pages[id]
      if (!page) throw Error('No chart of ' + id)
      const { home, lived } = page, country = page.country()
      chart = {
        id, name: country.name, country: id, bounds: country.bounds, signs: country.signs, streams: country.streams, roofs: country.roofs, home, lived,
        paint: (view, w, h, dpr, last, finish) => drawSheet(country, view, w, h, dpr, last, finish),
      }
    }
    made.set(id, chart)
    return chart
  }
}
