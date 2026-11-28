<template>
  <GameShell v-slot="{ prize, spin, done }">
    <GameFind
      :prize="prize"
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
