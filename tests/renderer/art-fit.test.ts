import { describe, expect, it } from 'vitest'
import { wideArtFit } from '../../src/renderer/src/art-fit'

describe('how a wide image fills its space (D-41)', () => {
  it('fills with a 16:9 image, within the 5% it was accepted with before', () => {
    expect(wideArtFit(1920, 1080)).toBe('cover')
    expect(wideArtFit(3840, 2160)).toBe('cover')
    expect(wideArtFit(1920, 1100)).toBe('cover')
    expect(wideArtFit(1920, 1150)).toBe('contain')
  })

  it('shows any other proportion whole, with bars', () => {
    expect(wideArtFit(1024, 768)).toBe('contain')
    expect(wideArtFit(3440, 1440)).toBe('contain')
    expect(wideArtFit(1000, 1000)).toBe('contain')
    expect(wideArtFit(0, 0)).toBe('contain')
  })
})
