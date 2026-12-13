/**
 * How a details, launch or Home image fills its space (D-41). A 16:9 image fills it, as before
 * D-41, cropping the little the space differs (the game page's panel is not exactly 16:9; the
 * owner saw thin bars there); any other proportion shows whole, with black bars.
 */
const SIXTEEN_NINE = 16 / 9
/** The tolerance 16:9 art was accepted with before D-41. */
const TOLERANCE = 0.05

export type ArtFit = 'cover' | 'contain'

export function wideArtFit(width: number, height: number): ArtFit {
  if (width <= 0 || height <= 0) return 'contain'
  return Math.abs(width / height - SIXTEEN_NINE) / SIXTEEN_NINE <= TOLERANCE ? 'cover' : 'contain'
}

/** Marks a loaded image with its fit; CSS reads `data-fit`. */
export function markWideArtFit(image: HTMLImageElement): void {
  image.dataset.fit = wideArtFit(image.naturalWidth, image.naturalHeight)
}
