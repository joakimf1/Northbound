// A browser lets a page make sound only once the player has given a sign.
// Which ones count differs: a key everywhere, the press of a mouse, but for a
// finger on a phone the end of the touch or the click after it (WebKit asks
// for a gesture it is handling or one just past), not its beginning.

/** Calls `wake` at every such sign, also those a panel keeps to itself. */
export function onSign(wake: () => void) {
  for (const sign of ['pointerdown', 'keydown', 'touchend', 'click'])
    window.addEventListener(sign, wake, { capture: true, passive: true })
}
