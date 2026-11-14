<template>
  <GameShell v-slot="{ prize, spin, done }">
    <GameConstellation
      :prize="prize"
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
