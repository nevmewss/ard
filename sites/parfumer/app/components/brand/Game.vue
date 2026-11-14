<template>
  <GameShell v-slot="{ spin, done }">
    <GameWheel
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
