export interface AudioDecoder {
  decodeAudioData(audioData: ArrayBuffer): Promise<AudioBuffer>
}

export interface AudioTask {
  trackUrl: string
  controller: AbortController
  resolve: (buffer: AudioBuffer) => void
  reject: (reason: unknown) => void
}