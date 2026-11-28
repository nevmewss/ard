export function useUnsavedGuard(isDirty: () => boolean, description: string) {
  const confirm = useConfirm()

  onBeforeRouteLeave(() => {
    if (!isDirty()) {
      return
    }
    return confirm({
      title: 'Есть несохранённые изменения',
      description,
      confirmLabel: 'Уйти без сохранения',
      cancelLabel: 'Остаться',
    })
  })

  const warn = (event: BeforeUnloadEvent) => {
    if (isDirty()) {
      event.preventDefault()
    }
  }
  window.addEventListener('beforeunload', warn)
  onScopeDispose(() => window.removeEventListener('beforeunload', warn))
}
