import redirects from '../oc-redirects.json'

// links of the OpenCart shop that limans.shop was before 15.11, all of them on /index.php
const { categories, products }: { categories: Record<string, string>; products: Record<string, number> } = redirects
const CARRIED = /^(utm_.+|fbclid|gclid|ttclid)$/

export default defineEventHandler(event => {
  const url = getRequestURL(event)
  if (url.pathname !== '/index.php' || (event.method !== 'GET' && event.method !== 'HEAD')) {
    return
  }
  const params = url.searchParams
  const route = params.get('route')
  let category: string | number | undefined
  if (route === 'product/product' || (route === null && params.has('product_id'))) {
    category = products[params.get('product_id') ?? '']
  } else if (route === 'product/category') {
    category = params.get('path')?.split('_').at(-1)
  }
  const target = (category !== undefined && categories[category]) || '/'

  const carried = new URLSearchParams([...params].filter(([key]) => CARRIED.test(key)))
  const query = carried.size ? `?${carried}` : ''
  return sendRedirect(event, target + query, 301)
})
