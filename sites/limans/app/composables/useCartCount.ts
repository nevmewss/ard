// the number on the cart: the bottles, the prize and the certificate, the same as on the round cart button
export function useCartCount() {
  const certificate = useCertificateStore()
  const { totals, hasPrize } = useCart()

  return computed(() => totals.value.units + (hasPrize.value ? 1 : 0) + (certificate.inCart ? 1 : 0))
}
