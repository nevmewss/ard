export default defineNuxtPlugin(() => {
  useHead({ titleTemplate: title => (title && title !== 'LIMANS' ? `${title} - LIMANS` : 'LIMANS') })
})
