import { joinURL } from 'ufo'

export default defineEventHandler(event => proxyRequest(event, joinURL(useRuntimeConfig(event).apiBase, event.path)))
