<script setup lang="ts">
import type { NuxtError } from '#app'
import { ru } from '@nuxt/ui/locale'

const props = defineProps<{ error: NuxtError }>()

const notFound = computed(() => props.error.statusCode === 404)

useHead({ title: () => (notFound.value ? 'Не найдено' : 'Ошибка') })
</script>

<template>
  <UApp :locale="ru">
    <NuxtLayout v-if="notFound">
      <AdminPanel title="Не найдено">
        <UEmpty
          icon="i-lucide-map-pin-off"
          title="Такой страницы нет"
          description="Проверьте адрес или выберите раздел в меню"
        >
          <template #actions>
            <UButton
              label="К товарам"
              @click="clearError({ redirect: '/products' })"
            />
          </template>
        </UEmpty>
      </AdminPanel>
    </NuxtLayout>
    <div
      v-else
      class="error-page"
    >
      <UEmpty
        icon="i-lucide-triangle-alert"
        title="Что-то пошло не так"
        description="Страница не открылась. Обычно помогает обновить её"
      >
        <template #actions>
          <UButton
            label="Обновить страницу"
            @click="reloadNuxtApp()"
          />
        </template>
      </UEmpty>
    </div>
  </UApp>
</template>

<style scoped>
.error-page {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  min-height: 100vh;
  padding: max(24px, calc(50vh - 120px)) 16px 24px;
  background: var(--ui-bg);
}
</style>
