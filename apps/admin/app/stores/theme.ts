export type ThemeStyle = 'plum' | 'graphite'

export const useThemeStore = defineStore('theme', () => {
  const style = ref<ThemeStyle>('plum')

  return { style }
})
