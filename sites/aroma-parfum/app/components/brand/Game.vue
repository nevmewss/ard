<template>
  <GameShell v-slot="{ prize, spin, done }">
    <GameMaze
      :prize="prize"
      @spin="spin"
      @done="done"
    />
  </GameShell>
</template>
