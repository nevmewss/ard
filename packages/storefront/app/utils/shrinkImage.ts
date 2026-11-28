const LONG_SIDE = 1280

export async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, LONG_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
    const shot = canvas.toDataURL('image/jpeg', 0.8)
    if (!shot.startsWith('data:image/jpeg;base64,')) {
      throw new Error('not a jpeg')
    }
    return shot
  } finally {
    URL.revokeObjectURL(url)
  }
}
