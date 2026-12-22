// A host that cannot serve .glb files beside the page (a claude.ai artifact)
// can map file names to other URLs with window.__northboundAssets.
const hosted = (globalThis as { __northboundAssets?: Record<string, string> })
  .__northboundAssets
const base = '/assets/characters/'

/** Where a character file is served (the portable build rewrites `base`). */
export const characterUrl = (file: string) => hosted?.[file] ?? base + file
