export const useGameStore = defineStore('game', () => {
  const prize = ref<'5' | null>(null)
  const spun = ref(false)
  const playing = ref(false)
  const popup = ref<'none' | 'game' | 'gift'>('none')
  const stored = ref(false)
  const dueAt = ref<number | null>(null)
  const badge = ref(false)
  const gateway = ref({ url: '', project: '', env: '' })

  return { prize, spun, playing, popup, stored, dueAt, badge, gateway }
})
