// the products of the "Новинки" list of the site, in the order of the admin, only the ones shown on the site
export async function useNovelties() {
  return useCatalog('novelties', ({ products, novelties }) => {
    const bySku = new Map(products.map(product => [product.sku, product]))
    return (novelties ?? []).flatMap(sku => bySku.get(sku) ?? [])
  })
}
