import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AudioPlayer } from './audio-player'

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void

  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })

  return { promise, resolve }
}

function createSource() {
  return {
    buffer: null as AudioBuffer | null,
    onended: null as (() => void) | null,
    connect: vi.fn(),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }
}

function createAudioHarness() {
  const sources: ReturnType<typeof createSource>[] = []

  const analyser = {
    fftSize: 0,
    smoothingTimeConstant: 0,
    connect: vi.fn(),
    disconnect: vi.fn(),
  }

  const context = {
    state: 'suspended' as AudioContextState,
    destination: {},
    resume: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    close: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    decodeAudioData: vi.fn(),
    createAnalyser: vi.fn(() => analyser),

    createBufferSource: vi.fn(() => {
      const source = createSource()
      sources.push(source)
      return source
    }),
  }

  vi.stubGlobal(
    'AudioContext',
    vi.fn(function () {
      return context
    }),
  )

  return { context, analyser, sources }
}

describe('AudioPlayer', () => {
  let harness: ReturnType<typeof createAudioHarness>

  beforeEach(() => {
    harness = createAudioHarness()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('connects the analyser and supports both frequency-bin sizes', async () => {
    const player = new AudioPlayer()

    expect(harness.analyser.connect).toHaveBeenCalledWith(
      harness.context.destination,
    )

    expect(harness.analyser.fftSize).toBe(512)

    player.setFrequencyBins(512)
    expect(harness.analyser.fftSize).toBe(1024)

    player.setFrequencyBins(256)
    expect(harness.analyser.fftSize).toBe(512)

    expect(player.decoder).toBe(harness.context)
    expect(player.analyser).toBe(harness.analyser)

    await player.dispose()
  })

  it('releases the previous source before starting another track', async () => {
    const player = new AudioPlayer()
    const firstBuffer = {} as AudioBuffer
    const secondBuffer = {} as AudioBuffer
    const firstEnded = vi.fn()

    await expect(
      player.play(firstBuffer, firstEnded),
    ).resolves.toBe(true)

    const firstSource = harness.sources[0]

    if (!firstSource) {
      throw new Error('Expected the first audio source.')
    }

    expect(firstSource.start).toHaveBeenCalledOnce()
    expect(firstSource.buffer).toBe(firstBuffer)

    await player.play(secondBuffer)

    expect(firstSource.stop).toHaveBeenCalledOnce()
    expect(firstSource.disconnect).toHaveBeenCalledOnce()
    expect(firstSource.buffer).toBeNull()
    expect(firstSource.onended).toBeNull()
    expect(firstEnded).not.toHaveBeenCalled()

    expect(harness.sources).toHaveLength(2)
    expect(harness.sources[1]?.buffer).toBe(secondBuffer)
    expect(player.isPlaying).toBe(true)

    player.stop()
    player.stop()

    expect(harness.sources[1]?.stop).toHaveBeenCalledOnce()
    expect(harness.sources[1]?.buffer).toBeNull()
    expect(player.isPlaying).toBe(false)

    await player.dispose()
  })

  it('does not start playback after Stop while resume is pending', async () => {
    const resuming = deferred<void>()
    harness.context.resume.mockReturnValueOnce(resuming.promise)

    const player = new AudioPlayer()
    const playing = player.play({} as AudioBuffer)

    player.stop()
    resuming.resolve(undefined)

    await expect(playing).resolves.toBe(false)

    expect(harness.context.createBufferSource).not.toHaveBeenCalled()
    expect(player.isPlaying).toBe(false)

    await player.dispose()
  })

  it('starts only the latest request when resume calls finish out of order', async () => {
    const firstResume = deferred<void>()
    const secondResume = deferred<void>()

    harness.context.resume
      .mockReturnValueOnce(firstResume.promise)
      .mockReturnValueOnce(secondResume.promise)

    const player = new AudioPlayer()
    const secondBuffer = {} as AudioBuffer

    const first = player.play({} as AudioBuffer)
    const second = player.play(secondBuffer)

    secondResume.resolve(undefined)
    await expect(second).resolves.toBe(true)

    firstResume.resolve(undefined)
    await expect(first).resolves.toBe(false)

    expect(harness.sources).toHaveLength(1)
    expect(harness.sources[0]?.buffer).toBe(secondBuffer)

    await player.dispose()
  })

  it('releases the source and notifies the caller when playback ends', async () => {
    const player = new AudioPlayer()
    const onEnded = vi.fn()

    await player.play({} as AudioBuffer, onEnded)

    const source = harness.sources[0]

    if (!source?.onended) {
      throw new Error('Expected an audio completion handler.')
    }

    source.onended()

    expect(source.disconnect).toHaveBeenCalledOnce()
    expect(source.buffer).toBeNull()
    expect(source.onended).toBeNull()
    expect(player.isPlaying).toBe(false)
    expect(onEnded).toHaveBeenCalledOnce()

    await player.dispose()
  })

  it('disposes resources once and prevents later playback', async () => {
    const player = new AudioPlayer()

    await player.play({} as AudioBuffer)

    await player.dispose()
    await player.dispose()

    expect(harness.sources[0]?.stop).toHaveBeenCalledOnce()
    expect(harness.sources[0]?.disconnect).toHaveBeenCalledOnce()
    expect(harness.sources[0]?.buffer).toBeNull()

    expect(harness.analyser.disconnect).toHaveBeenCalledOnce()
    expect(harness.context.close).toHaveBeenCalledOnce()

    await expect(
      player.play({} as AudioBuffer),
    ).rejects.toThrow('The audio player has been disposed.')

    expect(() => player.setFrequencyBins(512)).toThrow(
      'The audio player has been disposed.',
    )
  })
})