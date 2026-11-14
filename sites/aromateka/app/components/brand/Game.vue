<template>
  <GameShell v-slot="{ spin, done }">
    <GameWheelAnimal
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
