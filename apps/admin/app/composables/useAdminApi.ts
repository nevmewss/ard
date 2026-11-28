export function useAdminApi() {
  const session = useSessionStore()

  return $fetch.create({
    baseURL: '/api/admin',
    onResponseError({ response }) {
      if (response.status === 401) {
        session.account = null
        void navigateTo('/login')
      }
    },
  })
}
