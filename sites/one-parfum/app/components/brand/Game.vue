<template>
  <GameShell v-slot="{ prize, spin, done }">
    <GameJump
      :prize="prize"
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
