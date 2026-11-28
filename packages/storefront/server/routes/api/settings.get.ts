export default defineEventHandler(async event => (await latestCatalog(event)).settings)
