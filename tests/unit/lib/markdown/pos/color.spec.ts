import type { PosCategory, PosColor } from '/@/lib/markdown/pos/classify'
import { posColors } from '/@/lib/markdown/pos/classify'
import {
  defaultEnvironments,
  getPosColors,
  measureDistinction,
  oklabLightness,
  solveMix
} from '/@/lib/markdown/pos/color'

const schemes = ['light', 'dark'] as const

describe('pos colors', () => {
  it.each(schemes)('is the text color at 0%% (%s)', scheme => {
    expect(new Set(Object.values(getPosColors(scheme, 0)))).toEqual(
      new Set([defaultEnvironments[scheme].text])
    )
  })

  it.each(schemes)('keeps the lightness of the text color (%s)', scheme => {
    const textL = oklabLightness(defaultEnvironments[scheme].text) ?? 0
    for (const intensity of [0.3, 0.6, 1]) {
      const colors = getPosColors(scheme, intensity)
      for (const [category, color] of Object.entries(colors)) {
        const l = oklabLightness(color) ?? 0
        const posColor: PosColor = posColors[category as PosCategory]
        if (posColor.muted) {
          // 意味の薄い語は背景色寄りに薄くなる
          if (scheme === 'light') expect(l).toBeGreaterThanOrEqual(textL)
          else expect(l).toBeLessThanOrEqual(textL)
        } else {
          expect(l).toBeCloseTo(textL, 2)
        }
      }
    }
  })

  it.each([0.2, 0.4, 0.6])(
    'has the same distinction in light and dark at %s',
    intensity => {
      const light = measureDistinction('light', solveMix('light', intensity))
      const dark = measureDistinction('dark', solveMix('dark', intensity))
      expect(Math.abs(light - dark) / light).toBeLessThan(0.01)
    }
  )

  it('saturates when the scheme cannot be more colorful', () => {
    expect(solveMix('light', 1)).toBe(1)
    expect(solveMix('dark', 1)).toBe(1)
  })

  it('makes distinction proportional to intensity', () => {
    const full = measureDistinction('light', solveMix('light', 1))
    const half = measureDistinction('light', solveMix('light', 0.5))
    expect(half / full).toBeCloseTo(0.5, 2)
  })

  it('takes the background into account', () => {
    // 背景が変わっても同じ強さなら同じ色差になる
    const env = { background: '#000000', text: '#f2f5f8' }
    const target = measureDistinction('dark', solveMix('dark', 0.4))
    expect(
      measureDistinction('dark', solveMix('dark', 0.4, env), env)
    ).toBeCloseTo(target, 1)
  })

  it('outputs hex colors', () => {
    const colors = getPosColors('dark', 0.6, {
      background: '#1e1e1e',
      text: '#d4d4d4'
    })
    for (const color of Object.values(colors)) {
      expect(color).toMatch(/^#[\da-f]{6}$/)
    }
  })
})
