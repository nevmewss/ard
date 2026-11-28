<template>
  <GameShell v-slot="{ prize, spin, done }">
    <GameBombs
      :prize="prize"
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
