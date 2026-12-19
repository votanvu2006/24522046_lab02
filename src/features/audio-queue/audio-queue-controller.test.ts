import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AudioTaskQueue } from './audio-queue-controller'

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void

  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })

  return { promise, resolve }
}

function audioResponse() {
  return new Response(new ArrayBuffer(8), {
    status: 200,
  })
}

// Opaque decoder output: these tests verify queue behavior,
// not the browser's AudioBuffer implementation.
function fakeAudioBuffer(): AudioBuffer {
  return {} as AudioBuffer
}

describe('AudioTaskQueue', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('processes tasks in FIFO order without overlapping decoding', async () => {
    const firstDecode = deferred<AudioBuffer>()
    const firstBuffer = fakeAudioBuffer()
    const secondBuffer = fakeAudioBuffer()

    fetchMock.mockImplementation(async () => audioResponse())

    const decodeAudioData = vi.fn()
      .mockImplementationOnce(() => firstDecode.promise)
      .mockResolvedValueOnce(secondBuffer)

    const queue = new AudioTaskQueue({ decodeAudioData })

    const first = queue.enqueue('/first.wav')
    const second = queue.enqueue('/second.wav')

    await vi.waitFor(() => {
      expect(decodeAudioData).toHaveBeenCalledTimes(1)
    })

    // The next download cannot start while the first decode is pending.
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(queue.pendingCount).toBe(1)
    expect(queue.isBusy).toBe(true)

    firstDecode.resolve(firstBuffer)

    await expect(first).resolves.toBe(firstBuffer)
    await expect(second).resolves.toBe(secondBuffer)

    expect(
      fetchMock.mock.calls.map(([url]) => url),
    ).toEqual(['/first.wav', '/second.wav'])

    expect(decodeAudioData).toHaveBeenCalledTimes(2)
    expect(queue.pendingCount).toBe(0)
    expect(queue.isBusy).toBe(false)
  })

  it('cancels a pending task without downloading it', async () => {
    const decoding = deferred<AudioBuffer>()
    const buffer = fakeAudioBuffer()

    fetchMock.mockImplementation(async () => audioResponse())

    const decodeAudioData = vi.fn(() => decoding.promise)
    const queue = new AudioTaskQueue({ decodeAudioData })

    const first = queue.enqueue('/first.wav')
    const controller = new AbortController()
    const second = queue.enqueue('/cancelled.wav', controller.signal)

    // Attach the rejection handler before triggering cancellation.
    const cancelled = expect(second).rejects.toMatchObject({
      name: 'AbortError',
    })

    controller.abort()

    await cancelled
    expect(queue.pendingCount).toBe(0)

    await vi.waitFor(() => {
      expect(decodeAudioData).toHaveBeenCalledTimes(1)
    })

    decoding.resolve(buffer)
    await expect(first).resolves.toBe(buffer)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/first.wav')
  })

  it('aborts an active download and continues with the next task', async () => {
    const buffer = fakeAudioBuffer()

    fetchMock.mockImplementationOnce((_url, options) => {
      return new Promise<Response>((_resolve, reject) => {
        const signal = options?.signal

        if (!signal) {
          reject(new Error('Expected a fetch AbortSignal.'))
          return
        }

        signal.addEventListener(
          'abort',
          () => {
            reject(new DOMException('Aborted', 'AbortError'))
          },
          { once: true },
        )
      })
    })

    fetchMock.mockResolvedValueOnce(audioResponse())

    const decodeAudioData = vi.fn().mockResolvedValue(buffer)
    const queue = new AudioTaskQueue({ decodeAudioData })

    const first = queue.enqueue('/slow.wav')
    const second = queue.enqueue('/next.wav')

    const cancelled = expect(first).rejects.toMatchObject({
      name: 'AbortError',
    })

    queue.cancelCurrent()

    await cancelled
    await expect(second).resolves.toBe(buffer)

    const signal = fetchMock.mock.calls[0]?.[1]?.signal

    expect(signal?.aborted).toBe(true)
    expect(decodeAudioData).toHaveBeenCalledTimes(1)
    expect(queue.isBusy).toBe(false)
  })

  it('discards a cancelled decode and waits before starting the next task', async () => {
    const decoding = deferred<AudioBuffer>()
    const ignoredBuffer = fakeAudioBuffer()
    const nextBuffer = fakeAudioBuffer()

    fetchMock.mockImplementation(async () => audioResponse())

    const decodeAudioData = vi.fn()
      .mockImplementationOnce(() => decoding.promise)
      .mockResolvedValueOnce(nextBuffer)

    const queue = new AudioTaskQueue({ decodeAudioData })

    const first = queue.enqueue('/first.wav')
    const second = queue.enqueue('/second.wav')

    await vi.waitFor(() => {
      expect(decodeAudioData).toHaveBeenCalledTimes(1)
    })

    const cancelled = expect(first).rejects.toMatchObject({
      name: 'AbortError',
    })

    queue.cancelCurrent()
    await cancelled

    // Logical cancellation is immediate, but decoding still occupies
    // the worker until the browser finishes it.
    expect(queue.isBusy).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    decoding.resolve(ignoredBuffer)

    await expect(second).resolves.toBe(nextBuffer)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(queue.isBusy).toBe(false)
  })

  it('continues after HTTP and decoding errors', async () => {
    const buffer = fakeAudioBuffer()
    const decodingError = new Error('Invalid audio data.')

    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(audioResponse())
      .mockResolvedValueOnce(audioResponse())

    const decodeAudioData = vi.fn()
      .mockRejectedValueOnce(decodingError)
      .mockResolvedValueOnce(buffer)

    const queue = new AudioTaskQueue({ decodeAudioData })

    const missing = queue.enqueue('/missing.wav')
    const invalid = queue.enqueue('/invalid.wav')
    const valid = queue.enqueue('/valid.wav')

    const missingCheck = expect(missing).rejects.toThrow(
      'Audio download failed: HTTP 404.',
    )

    const invalidCheck = expect(invalid).rejects.toBe(decodingError)

    await Promise.all([missingCheck, invalidCheck])
    await expect(valid).resolves.toBe(buffer)

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(decodeAudioData).toHaveBeenCalledTimes(2)
    expect(queue.isBusy).toBe(false)
  })

  it('cancels all tasks and permits new work afterward', async () => {
    const decoding = deferred<AudioBuffer>()
    const buffer = fakeAudioBuffer()

    fetchMock.mockImplementation(async () => audioResponse())

    const decodeAudioData = vi.fn()
      .mockImplementationOnce(() => decoding.promise)
      .mockResolvedValueOnce(buffer)

    const queue = new AudioTaskQueue({ decodeAudioData })

    const first = queue.enqueue('/active.wav')
    const second = queue.enqueue('/pending.wav')

    await vi.waitFor(() => {
      expect(decodeAudioData).toHaveBeenCalledTimes(1)
    })

    const firstCheck = expect(first).rejects.toMatchObject({
      name: 'AbortError',
    })

    const secondCheck = expect(second).rejects.toMatchObject({
      name: 'AbortError',
    })

    queue.cancelAll()

    await Promise.all([firstCheck, secondCheck])
    expect(queue.pendingCount).toBe(0)

    decoding.resolve(fakeAudioBuffer())

    await vi.waitFor(() => {
      expect(queue.isBusy).toBe(false)
    })

    await expect(queue.enqueue('/new.wav')).resolves.toBe(buffer)

    expect(
      fetchMock.mock.calls.map(([url]) => url),
    ).toEqual(['/active.wav', '/new.wav'])
  })

  it('disposes active and pending work and rejects future requests', async () => {
    const decoding = deferred<AudioBuffer>()

    fetchMock.mockImplementation(async () => audioResponse())

    const decodeAudioData = vi.fn(() => decoding.promise)
    const queue = new AudioTaskQueue({ decodeAudioData })

    const first = queue.enqueue('/active.wav')
    const second = queue.enqueue('/pending.wav')

    await vi.waitFor(() => {
      expect(decodeAudioData).toHaveBeenCalledTimes(1)
    })

    const firstCheck = expect(first).rejects.toMatchObject({
      name: 'AbortError',
    })

    const secondCheck = expect(second).rejects.toMatchObject({
      name: 'AbortError',
    })

    queue.dispose()
    queue.dispose()

    await Promise.all([firstCheck, secondCheck])

    await expect(queue.enqueue('/later.wav')).rejects.toThrow(
      'Cannot enqueue tasks after the queue is disposed.',
    )

    decoding.resolve(fakeAudioBuffer())

    await vi.waitFor(() => {
      expect(queue.isBusy).toBe(false)
    })

    expect(queue.pendingCount).toBe(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid requests and removes external abort listeners after success', async () => {
    const buffer = fakeAudioBuffer()
    const controller = new AbortController()
    const alreadyAborted = new AbortController()

    alreadyAborted.abort()

    fetchMock.mockResolvedValue(audioResponse())

    const decodeAudioData = vi.fn().mockResolvedValue(buffer)
    const queue = new AudioTaskQueue({ decodeAudioData })

    await expect(queue.enqueue('   ')).rejects.toThrow(
      'An audio URL is required.',
    )

    await expect(
      queue.enqueue('/cancelled.wav', alreadyAborted.signal),
    ).rejects.toMatchObject({
      name: 'AbortError',
    })

    expect(fetchMock).not.toHaveBeenCalled()

    const removeListener = vi.spyOn(
      controller.signal,
      'removeEventListener',
    )

    await expect(
      queue.enqueue('/valid.wav', controller.signal),
    ).resolves.toBe(buffer)

    expect(removeListener).toHaveBeenCalledWith(
      'abort',
      expect.any(Function),
    )

    controller.abort()

    expect(queue.isBusy).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})