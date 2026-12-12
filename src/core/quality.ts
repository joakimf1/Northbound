export const profiles = {
  Low: { scale: 0.75, shadow: 512, hz: 8, grass: 17, trees: 24 },
  Medium: { scale: 1, shadow: 1024, hz: 15, grass: 24, trees: 32 },
  High: { scale: 1.5, shadow: 1536, hz: 30, grass: 32, trees: 42 },
  Ultra: { scale: 2, shadow: 2048, hz: 60, grass: 44, trees: 55 },
}
export function quality(name: string) {
  return Object.hasOwn(profiles, name)
    ? profiles[name as keyof typeof profiles]
    : profiles.High
}
