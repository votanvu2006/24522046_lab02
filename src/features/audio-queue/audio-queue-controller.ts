import type {
  AudioDecoder,
  AudioTask,
} from './audio-queue-contract'

function createAbortError() {
  return new DOMException('Audio task cancelled.', 'AbortError')
}

export class AudioTaskQueue {
  private queue: AudioTask[] = []
  private isProcessing = false
  private activeController: AbortController | null = null
  private decoder: AudioDecoder | null
  private disposed = false

  constructor(decoder: AudioDecoder) {
    this.decoder = decoder
  }

  get pendingCount(): number {
    return this.queue.length
  }

  get isBusy(): boolean {
    return this.isProcessing
  }

  enqueue(
    trackUrl: string,
    signal?: AbortSignal,
  ): Promise<AudioBuffer> {
    if (this.disposed) {
      return Promise.reject(
        new Error('Cannot enqueue tasks after the queue is disposed.'),
      )
    }

    if (!trackUrl.trim()) {
      return Promise.reject(new Error('An audio URL is required.'))
    }

    if (signal?.aborted) {
      return Promise.reject(createAbortError())
    }

    const controller = new AbortController()

    const promise = new Promise<AudioBuffer>((resolve, reject) => {
      const forwardAbort = () => {
        controller.abort()
      }

      const cleanup = () => {
        signal?.removeEventListener('abort', forwardAbort)
        controller.signal.removeEventListener('abort', handleAbort)
      }

      const task: AudioTask = {
        trackUrl: trackUrl.trim(),
        controller,

        resolve: (buffer) => {
          cleanup()
          resolve(buffer)
        },

        reject: (reason) => {
          cleanup()
          reject(reason)
        },
      }

      const handleAbort = () => {
        // A pending task must never start after cancellation.
        this.queue = this.queue.filter((queued) => queued !== task)
        task.reject(createAbortError())
      }

      controller.signal.addEventListener('abort', handleAbort, {
        once: true,
      })

      signal?.addEventListener('abort', forwardAbort, {
        once: true,
      })

      this.queue.push(task)

      // Covers cancellation before processing begins.
      if (signal?.aborted) {
        controller.abort()
      }

      void this.processNext()
    })

    return promise
  }

  cancelCurrent(): void {
    this.activeController?.abort()
  }

  cancelAll(): void {
    // Clear pending work before firing cancellation listeners.
    const pending = this.queue
    this.queue = []

    for (const task of pending) {
      task.controller.abort()
    }

    this.activeController?.abort()
  }

  dispose(): void {
    if (this.disposed) return

    this.disposed = true
    this.cancelAll()
    this.decoder = null
  }

  private async processNext(): Promise<void> {
    if (this.isProcessing || this.disposed) return

    this.isProcessing = true

    try {
      while (!this.disposed) {
        const task = this.queue.shift()

        if (!task) break

        this.activeController = task.controller

        try {
          const signal = task.controller.signal

          signal.throwIfAborted()

          const response = await fetch(task.trackUrl, {
            signal,
          })

          if (!response.ok) {
            throw new Error(
              `Audio download failed: HTTP ${response.status}.`,
            )
          }

          const audioData = await response.arrayBuffer()

          signal.throwIfAborted()

          const decoder = this.decoder

          if (!decoder) {
            throw createAbortError()
          }

          const buffer = await decoder.decodeAudioData(audioData)

          // Decoding cannot be physically aborted through AbortSignal.
          // Discard its result if cancellation happened while decoding.
          signal.throwIfAborted()

          task.resolve(buffer)
        } catch (error: unknown) {
          task.reject(
            task.controller.signal.aborted
              ? createAbortError()
              : error,
          )
        } finally {
          this.activeController = null
        }
      }
    } finally {
      this.isProcessing = false
    }
  }
}