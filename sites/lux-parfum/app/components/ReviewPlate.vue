<script setup lang="ts">
import avatarMaxim from '~/assets/images/review-maxim.webp'
import avatarAndriy from '~/assets/images/review-andriy.webp'
import avatarStas from '~/assets/images/review-stas.webp'

const ROTATE_MS = 12_000
const REVIEWS = [
  { name: 'Максим', text: 'Чудові парфюми', avatar: avatarMaxim },
  { name: 'Андрій', text: 'Стійкий аромат, приємна ціна', avatar: avatarAndriy },
  { name: 'Стас', text: 'Зручний каталог, задоволений продуктом', avatar: avatarStas },
]

const index = ref(0)
const review = computed(() => REVIEWS[index.value % REVIEWS.length]!)
const isDialogOpen = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  timer = setInterval(() => {
    index.value += 1
  }, ROTATE_MS)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <button
    type="button"
    class="review-plate"
    @click="isDialogOpen = true"
  >
    <img
      class="review-plate__avatar"
      :src="review.avatar"
      alt=""
      width="32"
      height="32"
    />
    <b class="review-plate__name">{{ review.name }}</b>
    <span class="review-plate__text">{{ review.text }}</span>
    <em class="review-plate__add">+ Додати відгук</em>
  </button>
  <ReviewDialog
    v-if="isDialogOpen"
    @close="isDialogOpen = false"
  />
</template>

<style scoped>
.review-plate {
  display: grid;
  grid-template-columns: 34px auto 1fr;
  align-items: center;
  gap: 5px 8px;
  width: 62vw;
  max-width: 430px;
  padding: 6px 8px;
  overflow: hidden;
  background: linear-gradient(135deg, #fff, #f2f4ff);
  border: 2px solid var(--color-secondary);
  border-radius: 15px;
  box-shadow: 0 10px 24px rgba(45, 56, 200, 0.16);
  color: #2029a4;
  font-family: inherit;
  font-size: 12px;
  font-weight: 800;
  text-align: left;
  cursor: pointer;
}

.review-plate__avatar {
  grid-row: 1 / 4;
  width: 32px;
  height: 32px;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
  object-fit: cover;
}

.review-plate__name {
  color: #18203b;
  font-size: 11px;
  font-weight: 700;
}

.review-plate__text {
  grid-column: 2 / 4;
  overflow: hidden;
  color: #2831a8;
  font-size: 9px;
  font-weight: 800;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.review-plate__add {
  grid-column: 2 / 4;
  color: #b90f28;
  font-size: 8px;
  font-style: normal;
  font-weight: 900;
}

@media (min-width: 640px) {
  .review-plate {
    width: min(430px, 60vw);
    padding: 9px 14px;
    font-size: inherit;
  }

  .review-plate__text {
    font-size: 10px;
  }
}
</style>
