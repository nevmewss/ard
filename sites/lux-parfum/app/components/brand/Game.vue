<template>
  <GameShell v-slot="{ spin, done }">
    <GameSlot
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
