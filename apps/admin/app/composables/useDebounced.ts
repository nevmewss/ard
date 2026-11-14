export function useDebounced<T>(source: Ref<T>, delayMs: number): Readonly<Ref<T>> {
  const debounced = ref(source.value) as Ref<T>
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(source, value => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      debounced.value = value
    }, delayMs)
  })
  onScopeDispose(() => clearTimeout(timer))
  return readonly(debounced) as Readonly<Ref<T>>
}
