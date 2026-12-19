import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { createAntiDriftTimer } from './anti-drift-timer'

describe('createAntiDriftTimer', () => {
  let now: number
  let nextFrameId: number
  let frames: Map<number, FrameRequestCallback>

  beforeEach(() => {
    now = 1_000_000
    nextFrameId = 0
    frames = new Map()

    vi.spyOn(Date, 'now').mockImplementation(() => now)

    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        nextFrameId += 1
        frames.set(nextFrameId, callback)
        return nextFrameId
      }),
    )

    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((id: number) => {
        frames.delete(id)
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function runNextFrameAfter(elapsedMs: number) {
    now += elapsedMs

    const entry = frames.entries().next().value

    if (!entry) {
      throw new Error('Expected a scheduled animation frame.')
    }

    const [id, callback] = entry
    frames.delete(id)
    callback(performance.now())
  }

  it('publishes the initial remaining time immediately', () => {
    const onTick = vi.fn()
    const stop = createAntiDriftTimer(5_000, onTick)

    expect(onTick).toHaveBeenCalledExactlyOnceWith(5_000)
    expect(frames.size).toBe(1)

    stop()
    expect(frames.size).toBe(0)
  })

  it('uses the deadline after delayed and irregular frames', () => {
    const onTick = vi.fn()
    const stop = createAntiDriftTimer(5_000, onTick)

    runNextFrameAfter(16)
    expect(onTick).toHaveBeenLastCalledWith(4_984)

    // Simulate a long pause without executing intermediate frames.
    runNextFrameAfter(3_000)
    expect(onTick).toHaveBeenLastCalledWith(1_984)

    runNextFrameAfter(700)
    expect(onTick).toHaveBeenLastCalledWith(1_284)

    expect(frames.size).toBe(1)
    stop()
  })

  it('finishes at the exact deadline and schedules no further frames', () => {
    const onTick = vi.fn()
    const stop = createAntiDriftTimer(1_000, onTick)

    runNextFrameAfter(1_000)

    expect(onTick).toHaveBeenLastCalledWith(0)
    expect(onTick).toHaveBeenCalledTimes(2)
    expect(frames.size).toBe(0)

    stop()
    expect(frames.size).toBe(0)
  })

  it('clamps the remaining time to zero after a long pause', () => {
    const onTick = vi.fn()

    createAntiDriftTimer(1_000, onTick)
    runNextFrameAfter(10_000)

    expect(onTick).toHaveBeenLastCalledWith(0)
    expect(frames.size).toBe(0)
  })

  it('handles zero duration without scheduling a frame', () => {
    const onTick = vi.fn()

    const stop = createAntiDriftTimer(0, onTick)

    expect(onTick).toHaveBeenCalledExactlyOnceWith(0)
    expect(requestAnimationFrame).not.toHaveBeenCalled()

    stop()
    stop()

    expect(onTick).toHaveBeenCalledTimes(1)
  })

  it('cancels pending work and ignores a stale callback', () => {
    const onTick = vi.fn()
    const stop = createAntiDriftTimer(5_000, onTick)

    const staleCallback = frames.values().next().value

    if (!staleCallback) {
      throw new Error('Expected an animation callback.')
    }

    stop()
    stop()

    expect(cancelAnimationFrame).toHaveBeenCalledTimes(1)
    expect(frames.size).toBe(0)

    // Even if an old callback is invoked, it must not publish again.
    now += 1_000
    staleCallback(performance.now())

    expect(onTick).toHaveBeenCalledTimes(1)
    expect(frames.size).toBe(0)
  })

  it.each([
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ])('rejects invalid duration %s', (duration) => {
    const onTick = vi.fn()

    expect(() => {
      createAntiDriftTimer(duration, onTick)
    }).toThrow(RangeError)

    expect(onTick).not.toHaveBeenCalled()
    expect(requestAnimationFrame).not.toHaveBeenCalled()
  })

  it('stops scheduling if the consumer callback throws', () => {
    let calls = 0

    const stop = createAntiDriftTimer(5_000, () => {
      calls += 1

      if (calls === 2) {
        throw new Error('Consumer failed.')
      }
    })

    expect(() => {
      runNextFrameAfter(100)
    }).toThrow('Consumer failed.')

    expect(frames.size).toBe(0)

    stop()
    expect(frames.size).toBe(0)
  })
})