import type { AudioDecoder } from './audio-queue-contract'

export type FrequencyBins = 256 | 512

export class AudioPlayer {
  private context: AudioContext
  private analyserNode: AnalyserNode
  private source: AudioBufferSourceNode | null = null
  private disposed = false
  private playbackVersion = 0

  constructor() {
    this.context = new AudioContext()
    this.analyserNode = this.context.createAnalyser()

    this.analyserNode.fftSize = 512
    this.analyserNode.smoothingTimeConstant = 0.8
    this.analyserNode.connect(this.context.destination)
  }

  get decoder(): AudioDecoder {
    return this.context
  }

  get analyser(): AnalyserNode {
    return this.analyserNode
  }

  get isPlaying(): boolean {
    return this.source !== null
  }

  setFrequencyBins(bins: FrequencyBins): void {
    this.ensureAvailable()

    // frequencyBinCount is half of fftSize.
    this.analyserNode.fftSize = bins * 2
  }

  async play(
    buffer: AudioBuffer,
    onEnded?: () => void,
  ): Promise<boolean> {
    this.ensureAvailable()
    this.stop()

    const version = this.playbackVersion

    await this.context.resume()

    // Stop, disposal, or a newer play request invalidates this request.
    if (this.disposed || version !== this.playbackVersion) {
      return false
    }

    const source = this.context.createBufferSource()
    source.buffer = buffer

    try {
      source.connect(this.analyserNode)

      source.onended = () => {
        const wasCurrent = this.source === source

        source.onended = null
        source.disconnect()
        source.buffer = null

        if (wasCurrent) {
          this.source = null
          onEnded?.()
        }
      }

      this.source = source
      source.start()

      return true
    } catch (error: unknown) {
      source.onended = null
      source.disconnect()
      source.buffer = null

      if (this.source === source) {
        this.source = null
      }

      throw error
    }
  }

  stop(): void {
    // Also invalidates play requests waiting for context.resume().
    this.playbackVersion += 1

    const source = this.source
    this.source = null

    if (!source) return

    source.onended = null

    try {
      source.stop()
    } finally {
      source.disconnect()
      source.buffer = null
    }
  }

  async dispose(): Promise<void> {
    if (this.disposed) return

    this.disposed = true

    try {
      this.stop()
    } finally {
      this.analyserNode.disconnect()

      if (this.context.state !== 'closed') {
        await this.context.close()
      }
    }
  }

  private ensureAvailable(): void {
    if (this.disposed) {
      throw new Error('The audio player has been disposed.')
    }
  }
}