import type { PosCategory } from './classify'
import { posClassPrefix } from './classify'

/** 品詞の色分けが有効なときに html 要素に付く data 属性 */
export const posColoringDatasetKey = 'posColoring'

const enabledSelector = `html[data-pos-coloring='true']`

export const posClassName = (category: PosCategory) =>
  `${posClassPrefix}${category}`

/**
 * 品詞の色分け用の CSS を生成する
 * html 要素の data 属性で有効/無効を切り替える
 * @param colors 品詞ごとの色 (`getPosColors` で現在のテーマ・強さに合わせて求めたもの)
 */
export const generatePosColoringCss = (
  colors: Readonly<Record<PosCategory, string>>
) => {
  const rules = (Object.entries(colors) as Array<[PosCategory, string]>).map(
    ([category, color]) =>
      `${enabledSelector} .${posClassName(category)}{color:${color}}`
  )
  // 背景色が固定されている要素の中では読みにくくなるので色分けしない
  rules.push(
    `${enabledSelector} mark [class^='${posClassPrefix}']{color:inherit}`
  )
  return rules.join('\n')
}
