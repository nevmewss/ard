<template>
  <GameShell v-slot="{ prize, spin, done }">
    <GameStop
      :prize="prize"
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
