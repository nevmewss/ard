<script setup lang="ts">
import type { NpItem } from '../composables/useNovaPoshta'

type Field = 'area' | 'city' | 'warehouse' | 'street'
type DeliveryType = 'warehouse' | 'postomat' | 'courier'

const TYPES: { key: DeliveryType; label: string }[] = [
  { key: 'warehouse', label: 'Відділення' },
  { key: 'postomat', label: 'Поштомат' },
  { key: 'courier', label: 'Кур’єр' },
]

const checkout = useCheckoutStore()
const novaPoshta = useNovaPoshta()
const root = useTemplateRef('root')
const courierEnabled = Boolean(useSiteConfig().checkout?.courier)

const openField = ref<Field | null>(null)
const areaHint = ref('Почніть вводити область')
const cityHint = ref('Спочатку оберіть область')
const warehouseHint = ref('Спочатку оберіть місто')
const streetHint = ref('Спочатку оберіть місто зі списку')
const citiesLoading = ref(false)
const warehousesLoading = ref(false)
const streets = ref<NpItem[]>([])
let latestRequest = 0
let latestStreets = 0
let streetTimer: ReturnType<typeof setTimeout> | undefined

const cityDisabled = computed(
  () => citiesLoading.value || (!checkout.manualCity && !(checkout.areaRef && checkout.cities.length))
)
const warehouseDisabled = computed(
  () => warehousesLoading.value || (!checkout.manualWarehouse && !(checkout.cityRef && checkout.warehouses.length))
)

const isCourier = computed(() => courierEnabled && checkout.deliveryType === 'courier')
const streetDisabled = computed(() => !checkout.cityRef)
const warehouseLabel = computed(() =>
  courierEnabled ? (checkout.deliveryType === 'postomat' ? 'Поштомат' : 'Відділення') : 'Нова пошта'
)

const fields = computed(() => [
  { key: 'area' as const, label: 'Область', hint: areaHint.value, disabled: false },
  { key: 'city' as const, label: 'Місто', hint: cityHint.value, disabled: cityDisabled.value },
  ...(isCourier.value
    ? [{ key: 'street' as const, label: 'Вулиця', hint: streetHint.value, disabled: streetDisabled.value }]
    : [
        {
          key: 'warehouse' as const,
          label: warehouseLabel.value,
          hint: warehouseHint.value,
          disabled: warehouseDisabled.value,
        },
      ]),
])

function ofType(item: NpItem): boolean {
  return !courierEnabled || (item.CategoryOfWarehouse === 'Postomat') === (checkout.deliveryType === 'postomat')
}

const suggestions = computed(() => {
  if (openField.value === 'area') {
    return checkout.areas.filter(item => novaPoshta.matches(item, checkout.area)).slice(0, 80)
  }
  if (openField.value === 'city') {
    return checkout.cities.filter(item => novaPoshta.matches(item, checkout.city)).slice(0, 80)
  }
  if (openField.value === 'warehouse') {
    return checkout.warehouses.filter(item => ofType(item) && novaPoshta.matches(item, checkout.warehouse)).slice(0, 80)
  }
  if (openField.value === 'street') {
    return streets.value
  }
  return []
})

const manualLabel = computed(() => {
  if (openField.value === 'area') {
    return 'Вписати адресу вручну'
  }
  return openField.value === 'city' ? 'Вписати місто вручну' : 'Вписати відділення вручну'
})

function label(field: Field, item: NpItem): string {
  if (field === 'city') {
    return item.AreaDescription ? `${item.Description} — ${item.AreaDescription} обл.` : item.Description
  }
  if (field === 'warehouse') {
    return item.Description || item.ShortAddress || `Відділення №${item.Number}`
  }
  if (field === 'street') {
    return [item.StreetsType, item.Description].filter(Boolean).join(' ')
  }
  return item.Description || item.DescriptionRu || ''
}

async function focusLater(field: Field) {
  await nextTick()
  document.getElementById(`checkout-${field}`)?.focus({ preventScroll: true })
}

function manualWarehouseOn() {
  checkout.manualWarehouse = true
  warehouseHint.value = 'Впишіть відділення вручну'
}

function manualCityOn() {
  checkout.manualCity = true
  cityHint.value = 'Впишіть місто вручну'
  openField.value = null
  focusLater('city')
  manualWarehouseOn()
}

function manualOn() {
  if (openField.value === 'warehouse') {
    manualWarehouseOn()
    openField.value = null
    focusLater('warehouse')
  } else {
    manualCityOn()
  }
}

function clearStreet() {
  clearTimeout(streetTimer)
  latestStreets += 1
  streets.value = []
  checkout.street = ''
  checkout.streetRef = ''
  checkout.courierErrors = { street: '', house: '' }
  streetHint.value = checkout.cityRef ? 'Почніть вводити вулицю' : 'Спочатку оберіть місто зі списку'
}

function chooseType(type: DeliveryType) {
  if (checkout.deliveryType === type) {
    return
  }
  checkout.deliveryType = type
  openField.value = null
  checkout.warehouse = ''
  checkout.warehouseRef = ''
  checkout.courierErrors = { street: '', house: '' }
}

function findStreets() {
  clearTimeout(streetTimer)
  const request = ++latestStreets
  const query = checkout.street.trim()
  if (!checkout.cityRef || !query) {
    streets.value = []
    return
  }
  streetTimer = setTimeout(async () => {
    try {
      const found = await novaPoshta.streets(checkout.cityRef, query)
      if (request === latestStreets) {
        streets.value = found
        streetHint.value = 'Почніть вводити вулицю'
      }
    } catch {
      if (request === latestStreets) {
        streets.value = []
        streetHint.value = 'Не вдалося завантажити вулиці, спробуйте ще раз'
      }
    }
  }, 300)
}

async function loadAreas() {
  if (checkout.areas.length) {
    return
  }
  areaHint.value = 'Завантаження областей…'
  try {
    checkout.areas = await novaPoshta.areas()
  } catch {
    checkout.areas = NOVA_POSHTA_AREAS
    checkout.manualCity = true
    cityHint.value = 'Впишіть місто вручну'
    manualWarehouseOn()
  }
  areaHint.value = 'Почніть вводити область'
}

async function loadCities(areaRef: string) {
  const request = ++latestRequest
  checkout.city = ''
  checkout.cityRef = ''
  checkout.warehouse = ''
  checkout.warehouseRef = ''
  checkout.cities = []
  checkout.warehouses = []
  clearStreet()
  cityHint.value = 'Завантаження міст…'
  warehouseHint.value = 'Спочатку оберіть місто'
  citiesLoading.value = true
  try {
    const cities = await novaPoshta.cities(areaRef)
    if (request !== latestRequest) {
      return
    }
    checkout.cities = cities
    checkout.manualCity = false
    checkout.manualWarehouse = false
    cityHint.value = 'Почніть вводити місто'
    citiesLoading.value = false
    focusLater('city')
  } catch {
    if (request === latestRequest) {
      citiesLoading.value = false
      manualCityOn()
    }
  }
}

async function loadWarehouses(cityRef: string) {
  const request = ++latestRequest
  checkout.warehouse = ''
  checkout.warehouseRef = ''
  checkout.warehouses = []
  warehouseHint.value = 'Завантаження відділень…'
  warehousesLoading.value = true
  try {
    const warehouses = await novaPoshta.warehouses(cityRef)
    if (request !== latestRequest) {
      return
    }
    checkout.warehouses = warehouses
    checkout.manualWarehouse = false
    warehouseHint.value = 'Почніть вводити відділення'
    warehousesLoading.value = false
    focusLater('warehouse')
  } catch {
    if (request === latestRequest) {
      warehousesLoading.value = false
      manualWarehouseOn()
      focusLater('warehouse')
    }
  }
}

function typed(field: Field) {
  if (field === 'area') {
    checkout.areaRef = ''
    if (!checkout.manualCity) {
      checkout.cityRef = ''
      checkout.warehouseRef = ''
      checkout.city = ''
      checkout.warehouse = ''
      checkout.cities = []
      checkout.warehouses = []
      cityHint.value = 'Спочатку оберіть область'
      warehouseHint.value = 'Спочатку оберіть місто'
    }
    clearStreet()
  } else if (field === 'city') {
    checkout.cityRef = ''
    if (!checkout.manualCity) {
      checkout.warehouseRef = ''
      checkout.warehouse = ''
      checkout.warehouses = []
      warehouseHint.value = 'Спочатку оберіть місто'
    }
    clearStreet()
  } else if (field === 'street') {
    checkout.streetRef = ''
    checkout.courierErrors.street = ''
    findStreets()
  } else {
    checkout.warehouseRef = ''
  }
  openField.value = field
}

function focused(field: Field) {
  const hasList = field === 'area' || (field === 'city' ? Boolean(checkout.areaRef) : Boolean(checkout.cityRef))
  if (hasList) {
    openField.value = field
  }
}

function pick(item: NpItem) {
  const field = openField.value
  openField.value = null
  if (field === 'area') {
    checkout.area = label('area', item)
    checkout.areaRef = item.Ref
    loadCities(item.Ref)
  } else if (field === 'city') {
    checkout.city = item.Description
    checkout.cityRef = item.Ref
    checkout.manualCity = false
    clearStreet()
    loadWarehouses(item.Ref)
  } else if (field === 'street') {
    checkout.street = label('street', item)
    checkout.streetRef = item.Ref
    checkout.courierErrors.street = ''
  } else if (field === 'warehouse') {
    checkout.warehouse = label('warehouse', item)
    checkout.warehouseRef = item.Ref || item.Number || checkout.warehouse
  }
}

function closeOutside(event: PointerEvent) {
  if (openField.value && !root.value?.contains(event.target as Node)) {
    openField.value = null
  }
}

onMounted(() => {
  if (checkout.manualCity) {
    cityHint.value = 'Впишіть місто вручну'
  } else if (checkout.areaRef) {
    cityHint.value = 'Почніть вводити місто'
  }
  if (checkout.manualWarehouse) {
    warehouseHint.value = 'Впишіть відділення вручну'
  } else if (checkout.cityRef) {
    warehouseHint.value = 'Почніть вводити відділення'
  }
  document.addEventListener('pointerdown', closeOutside)
  loadAreas()
})

onBeforeUnmount(() => {
  clearTimeout(streetTimer)
  document.removeEventListener('pointerdown', closeOutside)
})
</script>

<template>
  <div
    ref="root"
    class="checkout-delivery"
  >
    <div
      v-if="courierEnabled"
      class="checkout-delivery-types"
    >
      <button
        v-for="type in TYPES"
        :key="type.key"
        type="button"
        :class="['checkout-delivery-types__item', { active: checkout.deliveryType === type.key }]"
        :aria-pressed="checkout.deliveryType === type.key"
        @click="chooseType(type.key)"
      >
        {{ type.label }}
      </button>
    </div>
    <div
      v-for="field in fields"
      :key="field.key"
      class="checkout-delivery-field"
    >
      <label
        class="checkout-delivery-field__label"
        :for="`checkout-${field.key}`"
      >
        {{ field.label }}
      </label>
      <input
        :id="`checkout-${field.key}`"
        v-model="checkout[field.key]"
        class="checkout-delivery-field__input"
        :placeholder="field.hint"
        :disabled="field.disabled"
        autocomplete="off"
        @input="typed(field.key)"
        @focus="focused(field.key)"
      />
      <div
        v-if="openField === field.key"
        class="checkout-delivery-field-suggest"
      >
        <button
          v-for="item in suggestions"
          :key="item.Ref || item.Number"
          type="button"
          class="checkout-delivery-field-suggest__item"
          @click="pick(item)"
        >
          {{ label(field.key, item) }}
        </button>
        <template v-if="!suggestions.length && (field.key !== 'street' || checkout.street.trim())">
          <p class="checkout-delivery-field-suggest__status">Нічого не знайдено</p>
          <button
            v-if="field.key !== 'street'"
            type="button"
            class="checkout-delivery-field-suggest__manual"
            @click="manualOn"
          >
            {{ manualLabel }}
          </button>
        </template>
      </div>
      <p
        v-if="field.key === 'street' && checkout.courierErrors.street"
        class="checkout-delivery-field__error"
        role="alert"
      >
        {{ checkout.courierErrors.street }}
      </p>
    </div>
    <template v-if="isCourier">
      <div class="checkout-delivery-field">
        <label
          class="checkout-delivery-field__label"
          for="checkout-house"
        >
          Будинок
        </label>
        <input
          id="checkout-house"
          v-model="checkout.house"
          class="checkout-delivery-field__input"
          maxlength="20"
          autocomplete="off"
          @input="checkout.courierErrors.house = ''"
        />
        <p
          v-if="checkout.courierErrors.house"
          class="checkout-delivery-field__error"
          role="alert"
        >
          {{ checkout.courierErrors.house }}
        </p>
      </div>
      <div class="checkout-delivery-field">
        <label
          class="checkout-delivery-field__label"
          for="checkout-flat"
        >
          Квартира
        </label>
        <input
          id="checkout-flat"
          v-model="checkout.flat"
          class="checkout-delivery-field__input"
          placeholder="Необов’язково"
          maxlength="20"
          autocomplete="off"
        />
      </div>
    </template>
  </div>
</template>

<style scoped>
.checkout-delivery-types {
  display: flex;
  gap: 6px;
  margin-bottom: 14px;
}

.checkout-delivery-types__item {
  flex: 1;
  min-height: 42px;
  padding: 8px 6px;
  background: var(--color-bg);
  border: 1px solid var(--color-text);
  border-radius: 0;
  color: var(--color-text);
  font-family: inherit;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
}

.checkout-delivery-types__item.active {
  background: var(--color-text);
  color: var(--color-bg);
}

.checkout-delivery-field__error {
  margin: 5px 0 0;
  color: var(--color-accent);
  font-size: 13px;
  font-weight: 700;
}

.checkout-delivery-field {
  position: relative;
  margin-bottom: 12px;
}

.checkout-delivery-field__label {
  display: block;
  margin-bottom: 5px;
  color: var(--color-text-muted);
  font-size: 13px;
  font-weight: 800;
}

.checkout-delivery-field__input {
  width: 100%;
  min-height: 46px;
  padding: 10px 12px;
  background: var(--color-bg);
  border: 1px solid var(--color-text);
  border-radius: 0;
  color: var(--color-text);
  font-size: 16px;
  line-height: 1.35;
}

.checkout-delivery-field__input:focus {
  border-color: var(--color-accent);
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent) 14%, transparent);
}

.checkout-delivery-field__input:disabled {
  background: var(--color-bg-soft);
  cursor: not-allowed;
}

.checkout-delivery-field-suggest {
  position: absolute;
  top: 100%;
  right: 0;
  left: 0;
  z-index: 5;
  max-height: 230px;
  margin-top: 4px;
  overflow: auto;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius);
  box-shadow: var(--shadow-floating);
}

.checkout-delivery-field-suggest__item,
.checkout-delivery-field-suggest__status,
.checkout-delivery-field-suggest__manual {
  display: block;
  width: 100%;
  margin: 0;
  padding: 11px 13px;
  background: var(--color-bg);
  border: 0;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.35;
  text-align: left;
}

.checkout-delivery-field-suggest__item,
.checkout-delivery-field-suggest__manual {
  cursor: pointer;
}

.checkout-delivery-field-suggest__item:hover,
.checkout-delivery-field-suggest__item:focus-visible {
  background: color-mix(in srgb, var(--color-secondary) 6%, var(--color-bg));
  outline: none;
  color: var(--color-secondary);
}

.checkout-delivery-field-suggest__manual {
  border-bottom: 0;
  color: var(--color-secondary);
  font-weight: 600;
}
</style>
