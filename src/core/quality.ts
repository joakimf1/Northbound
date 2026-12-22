// mirror scales the 512 × 384 water reflection target; ao is the ambient
// occlusion resolution as a share of the drawing buffer. High and Ultra keep
// the original values.
// fur is the number of fur layers on the nearest animals; detail scales the
// distances at which buildings and animals turn into their plain versions.
export const profiles = {
  Low: {
    spray: 30,
    scale: 0.75,
    shadow: 512,
    hz: 8,
    grass: 17,
    trees: 24,
    mirror: 0.5,
    ao: 0.45,
    fur: 0,
    detail: 0.45,
  },
  Medium: {
    spray: 70,
    scale: 1,
    shadow: 1024,
    hz: 15,
    grass: 24,
    trees: 32,
    mirror: 0.75,
    ao: 0.5,
    fur: 7,
    detail: 0.7,
  },
  High: {
    spray: 128,
    scale: 1.5,
    shadow: 1536,
    hz: 30,
    grass: 32,
    trees: 42,
    mirror: 1,
    ao: 0.6,
    fur: 12,
    detail: 1,
  },
  Ultra: {
    spray: 224,
    scale: 2,
    shadow: 2048,
    hz: 60,
    grass: 44,
    trees: 55,
    mirror: 1,
    ao: 0.6,
    fur: 18,
    detail: 1.5,
  },
}
export function quality(name: string) {
  return Object.hasOwn(profiles, name)
    ? profiles[name as keyof typeof profiles]
    : profiles.High
}

/** Shared by everything that picks its own level of detail while drawing. */
export const detail = { value: 1, fur: 12 }
export function applyDetail(profile: { detail: number; fur: number }) {
  detail.value = profile.detail
  detail.fur = profile.fur
}
