export const AROMA_GROUP_ICONS: Readonly<Record<string, string>> = {
  Квіткові: '🌸',
  Фруктові: '🍓',
  "Дерев'яні": '🌳',
  Східні: '🪔',
  Фужерні: '🌿',
  Мускусні: '✨',
  Пряні: '🌶️',
  Гурманські: '🍰',
  Цитрусові: '🍋',
  Шипрові: '🍂',
  Водяні: '💧',
  Солодкі: '🍬',
  Зелені: '🍃',
  Шкіряні: '👜',
  Пудрові: '☁️',
  Альдегідні: '🫧',
  Свіжі: '❄️',
  Ароматичні: '🌱',
  Тропічні: '🌴',
  Акватичні: '🌊',
}

const GROUPS_LINE = /(Група аромату\s*-\s*)([^<\r\n]+)/

const lowerFirst = (word: string) => word.charAt(0).toLowerCase() + word.slice(1)

const ICON_BY_GROUP = new Map(Object.entries(AROMA_GROUP_ICONS).map(([group, icon]) => [lowerFirst(group), icon]))

export function addAromaGroupIcons(html: string): string {
  return html.replace(GROUPS_LINE, (_, head: string, list: string) => {
    const withIcons = list.replace(/[^/,]+/g, part => {
      const group = part.trim()
      const icon = ICON_BY_GROUP.get(lowerFirst(group.replaceAll('’', "'")))
      return icon ? part.replace(group, `${icon} ${group}`) : part
    })
    return head + withIcons
  })
}
