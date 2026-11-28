export type NpItem = {
  Ref: string
  Description: string
  DescriptionRu?: string
  AreaDescription?: string
  ShortAddress?: string
  Number?: string
  WarehouseStatus?: string
  CategoryOfWarehouse?: string
  StreetsType?: string
}

const ENDPOINT = 'https://api.novaposhta.ua/v2.0/json/'
const CACHE_PREFIX = 'np:'
const AREAS_TTL_MS = 30 * 24 * 60 * 60 * 1000
const NESTED_TTL_MS = 7 * 24 * 60 * 60 * 1000
const TIMEOUT_MS = 12_000
const ATTEMPTS = 3

function readCache(key: string): NpItem[] | null {
  try {
    const box = JSON.parse(localStorage.getItem(CACHE_PREFIX + key) ?? 'null')
    return Array.isArray(box?.data) && Date.now() < box.until ? box.data : null
  } catch {
    return null
  }
}

function writeCache(key: string, data: NpItem[], ttlMs: number): boolean {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ data, until: Date.now() + ttlMs }))
    return true
  } catch {
    return false
  }
}

async function request(modelName: string, calledMethod: string, methodProperties: object): Promise<NpItem[]> {
  let failure: unknown
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try {
      const answer = await $fetch<{ success: boolean; data: NpItem[] }>(ENDPOINT, {
        method: 'POST',
        body: { apiKey: '', modelName, calledMethod, methodProperties },
        timeout: TIMEOUT_MS,
        retry: 0,
      })
      if (!answer.success) {
        throw new Error('Nova Poshta answered without success')
      }
      return Array.isArray(answer.data) ? answer.data : []
    } catch (error) {
      failure = error
      if (attempt < ATTEMPTS - 1) {
        await new Promise(resolve => setTimeout(resolve, 400 * 2 ** attempt))
      }
    }
  }
  throw failure
}

async function cachedRequest(
  key: string,
  ttlMs: number,
  modelName: string,
  calledMethod: string,
  methodProperties: object
): Promise<NpItem[]> {
  const cached = readCache(key)
  if (cached) {
    request(modelName, calledMethod, methodProperties)
      .then(fresh => writeCache(key, fresh, ttlMs))
      .catch(() => null)
    return cached
  }
  const fresh = await request(modelName, calledMethod, methodProperties)
  writeCache(key, fresh, ttlMs)
  return fresh
}

function byTitle(a: NpItem, b: NpItem): number {
  return a.Description.localeCompare(b.Description, 'uk')
}

function normalize(text: string | undefined): string {
  return (text ?? '')
    .toLocaleLowerCase('uk-UA')
    .replace(/[’']/g, '')
    .replace(/ё/g, 'е')
    .replace(/ъ/g, '')
    .replace(/и/g, 'і')
    .replace(/ы/g, 'и')
    .replace(/э/g, 'е')
    .replace(/\s+/g, ' ')
    .trim()
}

export function useNovaPoshta() {
  function matches(item: NpItem, query: string): boolean {
    const needle = normalize(query)
    return (
      !needle ||
      [item.Description, item.DescriptionRu, item.ShortAddress, item.Number].some(text =>
        normalize(text).startsWith(needle)
      )
    )
  }

  async function areas(): Promise<NpItem[]> {
    return (await cachedRequest('areas', AREAS_TTL_MS, 'Address', 'getAreas', {})).sort(byTitle)
  }

  async function cities(areaRef: string): Promise<NpItem[]> {
    const list = await cachedRequest(`cities:${areaRef}`, NESTED_TTL_MS, 'Address', 'getCities', {
      AreaRef: areaRef,
      Limit: '1000',
    })
    return list.sort(byTitle)
  }

  async function warehouses(cityRef: string): Promise<NpItem[]> {
    const list = await cachedRequest(`warehouses:${cityRef}`, NESTED_TTL_MS, 'AddressGeneral', 'getWarehouses', {
      CityRef: cityRef,
      Limit: '1000',
    })
    return list
      .filter(item => !item.WarehouseStatus || item.WarehouseStatus === 'Working')
      .sort((a, b) => (Number(a.Number) || 999_999) - (Number(b.Number) || 999_999))
  }

  // street suggestions are asked per typed text, so they are not cached
  async function streets(cityRef: string, query: string): Promise<NpItem[]> {
    return request('Address', 'getStreet', { CityRef: cityRef, FindByString: query.trim(), Limit: '30' })
  }

  return { matches, areas, cities, warehouses, streets }
}
