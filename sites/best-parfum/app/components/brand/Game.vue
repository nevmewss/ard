<template>
  <GameShell v-slot="{ prize, spin, done }">
    <GameFlight
      :prize="prize"
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
