export async function goLandscape() {
  const orientation = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
    await orientation.lock?.('landscape')
  } catch {
    return
  }
}
