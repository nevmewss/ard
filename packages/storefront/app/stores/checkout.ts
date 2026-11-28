import type { NpItem } from '../composables/useNovaPoshta'

export const useCheckoutStore = defineStore('checkout', () => {
  const step = ref(0)
  const lastStep = ref(0)
  const name = ref('')
  const surname = ref('')
  const phone = ref('')
  const comment = ref('')
  const area = ref('')
  const city = ref('')
  const warehouse = ref('')
  const areaRef = ref('')
  const cityRef = ref('')
  const warehouseRef = ref('')
  const deliveryType = ref<'warehouse' | 'postomat' | 'courier'>('warehouse')
  const street = ref('')
  const streetRef = ref('')
  const house = ref('')
  const flat = ref('')
  const courierErrors = ref({ street: '', house: '' })
  const manualCity = ref(false)
  const manualWarehouse = ref(false)
  const areas = ref<NpItem[]>([])
  const cities = ref<NpItem[]>([])
  const warehouses = ref<NpItem[]>([])
  const premiumSet = ref(false)
  const fop = ref(false)
  const payment = ref<'' | 'cod' | 'fop'>('')
  const paymentScreenshot = ref('')

  function reset() {
    step.value = 0
    lastStep.value = 0
    name.value = ''
    surname.value = ''
    phone.value = ''
    comment.value = ''
    area.value = ''
    city.value = ''
    warehouse.value = ''
    areaRef.value = ''
    cityRef.value = ''
    warehouseRef.value = ''
    deliveryType.value = 'warehouse'
    street.value = ''
    streetRef.value = ''
    house.value = ''
    flat.value = ''
    courierErrors.value = { street: '', house: '' }
    manualCity.value = false
    manualWarehouse.value = false
    cities.value = []
    warehouses.value = []
    premiumSet.value = false
    fop.value = false
    payment.value = ''
    paymentScreenshot.value = ''
  }

  return {
    step,
    lastStep,
    name,
    surname,
    phone,
    comment,
    area,
    city,
    warehouse,
    areaRef,
    cityRef,
    warehouseRef,
    deliveryType,
    street,
    streetRef,
    house,
    flat,
    courierErrors,
    manualCity,
    manualWarehouse,
    areas,
    cities,
    warehouses,
    premiumSet,
    fop,
    payment,
    paymentScreenshot,
    reset,
  }
})
