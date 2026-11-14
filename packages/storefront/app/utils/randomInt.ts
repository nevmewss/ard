export function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1))
}

export function randomIntExcept(min: number, max: number, except: number): number {
  if (min >= max) {
    return min
  }
  const value = randomInt(min, max - 1)
  return value >= except ? value + 1 : value
}
