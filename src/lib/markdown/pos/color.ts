/**
 * 品詞の色分けの実際の色を計算する
 *
 * - 色の明るさは強さによらずテーマの本文色と同じ (意味の薄い語は少し薄く) にする
 * - 強さ 0% で本文色そのもの、強さを上げるほど品詞の色味が強くなる
 * - 「色の強さ」が同じならライト/ダークどちらでも同じくらい色が分かれて見えるように、
 *   背景の明るさを考慮した色の見えモデル (CAM16-UCS) で品詞間の平均色差を測り、
 *   強さ p のときの平均色差が p × (基準の色差) になるように、本文色との混ぜ具合をテーマごとに逆算する
 *   (本文色が白に近いダークテーマは出せる色味に限りがあるので、限界に達したらそれ以上は強くならない)
 */
import type { PosCategory, PosColor } from './classify'
import { posColors } from './classify'

export type PosColorScheme = 'light' | 'dark'

type Vec3 = readonly [number, number, number]

export type PosColorEnvironment = {
  /** 背景色 (#rrggbb)。色の見え方の計算に使う */
  background?: string
  /** 本文色 (#rrggbb)。色の明るさと強さ 0% のときの色に使う */
  text?: string
}

/** traQ のデフォルトテーマの背景色と本文色。基準の色差の計算にも使う */
export const defaultEnvironments: Record<
  PosColorScheme,
  Required<PosColorEnvironment>
> = {
  light: { background: '#ffffff', text: '#49535b' },
  dark: { background: '#242b33', text: '#f2f5f8' }
}

/** 意味の薄い語を本文色からどれだけ薄く (背景色寄りに) するか (OKLab の明度差) */
const mutedLightnessOffset = 0.1

// ---- 色空間の変換 ----

const oklabToLinearSrgb = ([L, a, b]: Vec3): Vec3 => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ]
}

const oklchToLinearSrgb = (L: number, C: number, h: number) => {
  const rad = (h * Math.PI) / 180
  return oklabToLinearSrgb([L, C * Math.cos(rad), C * Math.sin(rad)])
}

const isInGamut = (rgb: Vec3, eps = 1e-6) =>
  rgb.every(v => v >= -eps && v <= 1 + eps)

/**
 * sRGB の範囲に収まるまで明度と色相を保ったまま彩度を下げる
 */
const gamutMappedLinearSrgb = (L: number, C: number, h: number): Vec3 => {
  const clamp = (rgb: Vec3): Vec3 =>
    rgb.map(v => Math.min(1, Math.max(0, v))) as unknown as Vec3

  if (L <= 0) return [0, 0, 0]
  if (L >= 1) return [1, 1, 1]
  const full = oklchToLinearSrgb(L, C, h)
  if (isInGamut(full)) return clamp(full)

  let lo = 0
  let hi = C
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    if (isInGamut(oklchToLinearSrgb(L, mid, h))) lo = mid
    else hi = mid
  }
  return clamp(oklchToLinearSrgb(L, lo, h))
}

const encodeSrgb = (v: number) =>
  v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
const decodeSrgb = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4

const linearSrgbToHex = (rgb: Vec3) =>
  `#${rgb
    .map(v =>
      Math.round(encodeSrgb(v) * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`

const hexToLinearSrgb = (hex: string): Vec3 | undefined => {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex)
  if (!m) return undefined
  return [m[1], m[2], m[3]].map(x =>
    decodeSrgb(parseInt(x ?? '0', 16) / 255)
  ) as unknown as Vec3
}

const linearSrgbToOklab = ([r, g, b]: Vec3): Vec3 => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ]
}

const linearSrgbToXyz = ([r, g, b]: Vec3): Vec3 => [
  100 * (0.4124564 * r + 0.3575761 * g + 0.1804375 * b),
  100 * (0.2126729 * r + 0.7151522 * g + 0.072175 * b),
  100 * (0.0193339 * r + 0.119192 * g + 0.9503041 * b)
]

// ---- CAM16-UCS ----

const M16 = [
  [0.401288, 0.650173, -0.051461],
  [-0.250268, 1.204414, 0.045854],
  [-0.002079, 0.048952, 0.953127]
] as const

const mul = (m: typeof M16, [x, y, z]: Vec3): Vec3 => [
  m[0][0] * x + m[0][1] * y + m[0][2] * z,
  m[1][0] * x + m[1][1] * y + m[1][2] * z,
  m[2][0] * x + m[2][1] * y + m[2][2] * z
]

/**
 * 背景の明るさを考慮した CAM16-UCS の座標を求める関数を作る
 * @param backgroundY 背景の相対輝度 (0-100)
 */
const createCam16Ucs = (backgroundY: number) => {
  const adaptingLuminance = 40
  const whiteXyz: Vec3 = [95.047, 100, 108.883]
  const rgbW = mul(M16, whiteXyz)
  const d = Math.min(
    1,
    Math.max(0, 1 - (1 / 3.6) * Math.exp((-adaptingLuminance - 42) / 92))
  )
  const dRgb = rgbW.map(v => (d * 100) / v + 1 - d)
  const k = 1 / (5 * adaptingLuminance + 1)
  const fl =
    0.2 * k ** 4 * 5 * adaptingLuminance +
    0.1 * (1 - k ** 4) ** 2 * Math.cbrt(5 * adaptingLuminance)
  const n = Math.max(backgroundY, 1) / 100
  const z = 1.48 + Math.sqrt(n)
  const nbb = 0.725 * (1 / n) ** 0.2
  const c = 0.69 // 周囲: average

  const adapt = (rgb: Vec3) =>
    rgb.map((v, i) => {
      const x = (dRgb[i] ?? 1) * v
      const f = ((fl * Math.abs(x)) / 100) ** 0.42
      return (Math.sign(x) * 400 * f) / (27.13 + f) + 0.1
    }) as unknown as Vec3
  const achromatic = ([r, g, b]: Vec3) => (2 * r + g + b / 20 - 0.305) * nbb
  const aw = achromatic(adapt(rgbW))

  return (xyz: Vec3): Vec3 => {
    const [r, g, b] = adapt(mul(M16, xyz))
    const a = r - (12 * g) / 11 + b / 11
    const bb = (r + g - 2 * b) / 9
    const h = Math.atan2(bb, a)
    const et = 0.25 * (Math.cos(h + 2) + 3.8)
    const j = 100 * Math.max(achromatic([r, g, b]) / aw, 0) ** (c * z)
    const denominator = r + g + (21 / 20) * b
    const t =
      denominator === 0
        ? 0
        : ((50000 / 13) * nbb * et * Math.hypot(a, bb)) / denominator
    const chroma = t ** 0.9 * Math.sqrt(j / 100) * (1.64 - 0.29 ** n) ** 0.73
    const m = chroma * fl ** 0.25
    const jp = (1.7 * j) / (1 + 0.007 * j)
    const mp = Math.log(1 + 0.0228 * m) / 0.0228
    return [jp, mp * Math.cos(h), mp * Math.sin(h)]
  }
}

// ---- 品詞の色 ----

const categories = Object.keys(posColors) as PosCategory[]

type ResolvedEnvironment = {
  scheme: PosColorScheme
  textLab: Vec3
  toUcs: (xyz: Vec3) => Vec3
}

const resolveEnvironment = (
  scheme: PosColorScheme,
  env: PosColorEnvironment = {}
): ResolvedEnvironment => {
  const defaults = defaultEnvironments[scheme]
  const text =
    hexToLinearSrgb(env.text ?? defaults.text) ??
    (hexToLinearSrgb(defaults.text) as Vec3)
  const background =
    hexToLinearSrgb(env.background ?? defaults.background) ??
    (hexToLinearSrgb(defaults.background) as Vec3)
  return {
    scheme,
    textLab: linearSrgbToOklab(text),
    toUcs: createCam16Ucs(linearSrgbToXyz(background)[1])
  }
}

/**
 * 本文色と mix の割合で混ぜた (OKLab で補間した) 品詞の色を求める
 * mix = 1 で品詞の色そのもの、mix = 0 で本文色
 */
const mixedColor = (
  color: PosColor,
  env: ResolvedEnvironment,
  mix: number
): Vec3 => {
  const [textL, textA, textB] = env.textLab
  // 明るさは本文色と同じ。意味の薄い語は背景色寄りに薄くする
  const towardBackground = env.scheme === 'light' ? 1 : -1
  const fullL = color.muted
    ? textL + towardBackground * mutedLightnessOffset
    : textL
  const rad = (color.hue * Math.PI) / 180
  const fullA = color.chroma * Math.cos(rad)
  const fullB = color.chroma * Math.sin(rad)

  const l = textL + mix * (fullL - textL)
  const a = textA + mix * (fullA - textA)
  const b = textB + mix * (fullB - textB)
  return gamutMappedLinearSrgb(
    l,
    Math.hypot(a, b),
    (Math.atan2(b, a) * 180) / Math.PI
  )
}

/**
 * 品詞間の平均色差 (CAM16-UCS)
 */
const distinction = (env: ResolvedEnvironment, mix: number) => {
  const points = categories.map(category =>
    env.toUcs(linearSrgbToXyz(mixedColor(posColors[category], env, mix)))
  )
  let sum = 0
  let count = 0
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const [a, b] = [points[i], points[j]]
      if (!a || !b) continue
      sum += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      count++
    }
  }
  return count === 0 ? 0 : sum / count
}

let referenceDistinctionCache: number | undefined
/**
 * 強さ 100% のときの色差の基準
 * デフォルトテーマで、ライト/ダークのうち色差が大きい方の強さ 100% の値とする
 */
const referenceDistinction = () => {
  referenceDistinctionCache ??= Math.max(
    ...(['light', 'dark'] as const).map(scheme =>
      distinction(resolveEnvironment(scheme), 1)
    )
  )
  return referenceDistinctionCache
}

const solveMixResolved = (env: ResolvedEnvironment, intensity: number) => {
  if (intensity <= 0) return 0
  const target = Math.min(intensity, 1) * referenceDistinction()
  // 出せる色味の限界に達したらそれ以上は強くしない
  if (distinction(env, 1) <= target) return 1

  let lo = 0
  let hi = 1
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    if (distinction(env, mid) < target) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/**
 * 強さ (0-1) に対応する本文色との混ぜ具合を求める
 */
export const solveMix = (
  scheme: PosColorScheme,
  intensity: number,
  env?: PosColorEnvironment
) => solveMixResolved(resolveEnvironment(scheme, env), intensity)

/**
 * 混ぜ具合から測った品詞間の平均色差 (テスト・調整用)
 */
export const measureDistinction = (
  scheme: PosColorScheme,
  mix: number,
  env?: PosColorEnvironment
) => distinction(resolveEnvironment(scheme, env), mix)

/**
 * 色の明るさ (OKLab の明度) を求める (テスト・調整用)
 */
export const oklabLightness = (hex: string) => {
  const rgb = hexToLinearSrgb(hex)
  return rgb ? linearSrgbToOklab(rgb)[0] : undefined
}

const colorsCache = new Map<string, Record<PosCategory, string>>()

/**
 * 品詞ごとの色 (#rrggbb) を求める
 * @param intensity 色の強さ (0-1)。0 で本文色そのもの
 */
export const getPosColors = (
  scheme: PosColorScheme,
  intensity: number,
  env: PosColorEnvironment = {}
): Record<PosCategory, string> => {
  const key = `${scheme}|${intensity}|${env.background}|${env.text}`
  const cached = colorsCache.get(key)
  if (cached) return cached

  const resolved = resolveEnvironment(scheme, env)
  const mix = solveMixResolved(resolved, intensity)
  const colors = Object.fromEntries(
    categories.map(category => [
      category,
      linearSrgbToHex(mixedColor(posColors[category], resolved, mix))
    ])
  ) as Record<PosCategory, string>
  colorsCache.set(key, colors)
  return colors
}
