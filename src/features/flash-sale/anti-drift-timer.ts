export type TimerCleanup = () => void

export function createAntiDriftTimer(
  durationMs: number,
  onTick: (remaining: number) => void,
): TimerCleanup {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    throw new RangeError(
      'Timer duration must be a finite, non-negative number.',
    )
  }

  const targetTime = Date.now() + durationMs

  let frameId: number | null = null
  let stopped = false

  function tick() {
    // The scheduled frame is now executing.
    frameId = null

    if (stopped) return

    const remaining = Math.max(0, targetTime - Date.now())

    try {
      onTick(remaining)
    } catch (error: unknown) {
      stopped = true
      throw error
    }

    if (stopped) return

    if (remaining === 0) {
      stopped = true
      return
    }

    frameId = requestAnimationFrame(tick)
  }

  // Publish the initial value without waiting for the first frame.
  tick()

  return () => {
    if (stopped) return

    stopped = true

    if (frameId !== null) {
      cancelAnimationFrame(frameId)
      frameId = null
    }
  }
}