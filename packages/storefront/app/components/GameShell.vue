<script setup lang="ts">
const game = useGameStore()
const { spin } = useGame()

function onSpin() {
  game.playing = true
  game.stored = spin()
}

function onDone() {
  game.popup = 'gift'
}
</script>

<template>
  <section
    class="game-shell"
    aria-label="Гра з подарунком"
  >
    <slot
      :prize="GAME_PRIZE"
      :spin="onSpin"
      :done="onDone"
    />
  </section>
</template>
