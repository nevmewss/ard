const storageKey = 'admin-theme'

function readSaved(): string | null {
  try {
    return localStorage.getItem(storageKey)
  } catch {
    return null
  }
}

function save(style: string): boolean {
  try {
    localStorage.setItem(storageKey, style)
    return true
  } catch {
    return false
  }
}

export default defineNuxtPlugin(() => {
  const theme = useThemeStore()
  const saved = readSaved()
  if (saved === 'plum' || saved === 'graphite') {
    theme.style = saved
  }

  watch(
    () => theme.style,
    style => {
      document.documentElement.dataset.style = style
      save(style)
    },
    { immediate: true }
  )
})
