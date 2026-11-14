import { visitAttribution } from '@limans/domain/visit-attribution'

export default defineNuxtPlugin(() => {
  const attribution = useAttributionStore()
  // the page can be a copy rendered for another address, for example one an app fetched ahead of the click
  attribution.marks = visitAttribution({
    saved: attribution.marks,
    pageUrl: location.href,
    referrer: document.referrer,
  })
})
