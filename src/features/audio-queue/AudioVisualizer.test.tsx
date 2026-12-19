import { cleanup, render, screen } from '@testing-library/react'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AudioVisualizer } from './AudioVisualizer'

describe('AudioVisualizer', () => {
  let callbacks: Map<number, FrameRequestCallback>
  let nextFrameId: number

  const drawingContext = {
    fillStyle: '',
    font: '',
    textAlign: '',
    fillRect: vi.fn(),
    fillText: vi.fn(),
  }

  beforeEach(() => {
    callbacks = new Map()
    nextFrameId = 0

    drawingContext.fillRect.mockClear()
    drawingContext.fillText.mockClear()

    vi.spyOn(
      HTMLCanvasElement.prototype,
      'getContext',
    ).mockReturnValue(
      drawingContext as unknown as CanvasRenderingContext2D,
    )

    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        nextFrameId += 1
        callbacks.set(nextFrameId, callback)
        return nextFrameId
      }),
    )

    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((id: number) => {
        callbacks.delete(id)
      }),
    )
  })

  afterEach(() => {
    // Run effect cleanup while animation mocks still exist.
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function runNextFrame() {
    const entry = callbacks.entries().next().value

    if (!entry) {
      throw new Error('Expected a scheduled animation frame.')
    }

    const [id, callback] = entry
    callbacks.delete(id)
    callback(performance.now() + 20)
  }

  function createAnalyser(binCount: number) {
    return {
      frequencyBinCount: binCount,
      getByteFrequencyData: vi.fn((data: Uint8Array) => {
        data.fill(128)
      }),
    }
  }

  it('shows an idle canvas without scheduling animation', () => {
    render(
      <AudioVisualizer
        analyser={null}
        isPlaying={false}
        bins={256}
      />,
    )

    expect(
      screen.getByRole('img', {
        name: 'Live audio frequency spectrum',
      }),
    ).toBeInTheDocument()

    expect(drawingContext.fillText).toHaveBeenCalled()
    expect(requestAnimationFrame).not.toHaveBeenCalled()
    expect(callbacks.size).toBe(0)
  })

  it('reads frequency data and cancels animation when playback stops', () => {
    const analyser = createAnalyser(256)

    const { rerender } = render(
      <AudioVisualizer
        analyser={analyser as unknown as AnalyserNode}
        isPlaying
        bins={256}
      />,
    )

    expect(callbacks.size).toBe(1)

    runNextFrame()

    expect(analyser.getByteFrequencyData).toHaveBeenCalledOnce()
    expect(
      analyser.getByteFrequencyData.mock.calls[0]?.[0].length,
    ).toBe(256)

    // One future frame remains scheduled, not a growing collection.
    expect(callbacks.size).toBe(1)

    rerender(
      <AudioVisualizer
        analyser={analyser as unknown as AnalyserNode}
        isPlaying={false}
        bins={256}
      />,
    )

    expect(cancelAnimationFrame).toHaveBeenCalled()
    expect(callbacks.size).toBe(0)
  })

  it('restarts with the new bin size and cleans up on unmount', () => {
    const analyser = createAnalyser(256)

    const { rerender, unmount } = render(
      <AudioVisualizer
        analyser={analyser as unknown as AnalyserNode}
        isPlaying
        bins={256}
      />,
    )

    runNextFrame()

    analyser.frequencyBinCount = 512

    rerender(
      <AudioVisualizer
        analyser={analyser as unknown as AnalyserNode}
        isPlaying
        bins={512}
      />,
    )

    expect(callbacks.size).toBe(1)

    runNextFrame()

    expect(
      analyser.getByteFrequencyData.mock.calls.at(-1)?.[0].length,
    ).toBe(512)

    expect(callbacks.size).toBe(1)

    unmount()

    expect(callbacks.size).toBe(0)
  })
})