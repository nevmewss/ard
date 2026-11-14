import ConfirmModal, { type ConfirmOptions } from '~/components/ConfirmModal.vue'

export function useConfirm() {
  const overlay = useOverlay()

  return async (options: ConfirmOptions) =>
    (await overlay.create(ConfirmModal, { destroyOnClose: true }).open(options)) === true
}
