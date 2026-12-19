import { useEffect, useId, useRef, useState } from 'react'
import { AudioTaskQueue } from './audio-queue-controller'
import { AudioPlayer } from './audio-player'
import type { FrequencyBins } from './audio-player'
import { AudioVisualizer } from './AudioVisualizer'
import './AudioQueuePage.css'

type TrackStatus = 'preparing' | 'ready' | 'cancelled' | 'error'

interface Track {
  id: string
  name: string
  status: TrackStatus
  duration?: number
  error?: string
}

interface AudioSession {
  player: AudioPlayer
  queue: AudioTaskQueue
  controllers: Map<string, AbortController>
  buffers: Map<string, AudioBuffer>
}

const MAX_TRACKS = 8
const MAX_FILE_SIZE = 10 * 1024 * 1024

const statusLabels: Record<TrackStatus, string> = {
  preparing: 'Preparing (FIFO)',
  ready: 'Ready',
  cancelled: 'Cancelled',
  error: 'Error',
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred.'
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const remaining = Math.floor(seconds % 60)

  return `${minutes}:${String(remaining).padStart(2, '0')}`
}

export function AudioQueuePage() {
  const inputId = useId()
  const hintId = useId()
  const binsId = useId()

  const sessionRef = useRef<AudioSession | null>(null)

  const [tracks, setTracks] = useState<Track[]>([])
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [message, setMessage] = useState(
    'Choose audio files to get started.',
  )
  const [frequencyBins, setFrequencyBins] =
    useState<FrequencyBins>(256)
  const [analyser, setAnalyser] =
    useState<AnalyserNode | null>(null)

  useEffect(() => {
    return () => {
      const session = sessionRef.current
      sessionRef.current = null

      if (!session) return

      session.queue.dispose()
      session.controllers.clear()
      session.buffers.clear()

      void session.player.dispose().catch((error: unknown) => {
        console.error('Could not close the audio player.', error)
      })
    }
  }, [])

  function getSession(): AudioSession {
    if (sessionRef.current) return sessionRef.current

    // Create audio resources from a user interaction.
    const player = new AudioPlayer()
    player.setFrequencyBins(frequencyBins)

    const session: AudioSession = {
      player,
      queue: new AudioTaskQueue(player.decoder),
      controllers: new Map(),
      buffers: new Map(),
    }

    sessionRef.current = session
    setAnalyser(player.analyser)

    return session
  }

  function updateTrack(id: string, changes: Partial<Track>) {
    setTracks((previous) =>
      previous.map((track) =>
        track.id === id ? { ...track, ...changes } : track,
      ),
    )
  }

  function addFiles(files: File[]) {
    if (files.length === 0) return

    if (tracks.length + files.length > MAX_TRACKS) {
      setMessage(
        `Keep at most ${MAX_TRACKS} tracks. Clear the queue first.`,
      )
      return
    }

    if (files.some((file) => file.size > MAX_FILE_SIZE)) {
      setMessage('Each audio file must be no larger than 10 MB.')
      return
    }

    let session: AudioSession

    try {
      session = getSession()
    } catch (error: unknown) {
      setMessage(errorMessage(error))
      return
    }

    const additions = files.map((file) => ({
      file,
      id: crypto.randomUUID(),
    }))

    setTracks((previous) => [
      ...previous,
      ...additions.map(({ file, id }): Track => ({
        id,
        name: file.name,
        status: 'preparing',
      })),
    ])

    setMessage(
      `Added ${files.length} track(s) in selection order.`,
    )

    for (const { file, id } of additions) {
      const controller = new AbortController()
      const url = URL.createObjectURL(file)

      session.controllers.set(id, controller)

      void session.queue
        .enqueue(url, controller.signal)
        .then((buffer) => {
          if (
            sessionRef.current !== session ||
            controller.signal.aborted
          ) {
            return
          }

          session.buffers.set(id, buffer)

          updateTrack(id, {
            status: 'ready',
            duration: buffer.duration,
          })
        })
        .catch((error: unknown) => {
          if (sessionRef.current !== session) return

          const cancelled =
            controller.signal.aborted ||
            (error instanceof Error &&
              error.name === 'AbortError')

          updateTrack(id, {
            status: cancelled ? 'cancelled' : 'error',
            error: cancelled
              ? undefined
              : errorMessage(error),
          })
        })
        .finally(() => {
          session.controllers.delete(id)
          URL.revokeObjectURL(url)
        })
    }
  }

  async function playTrack(id: string) {
    const session = sessionRef.current
    const buffer = session?.buffers.get(id)

    if (!session || !buffer) return

    setPlayingId(null)

    try {
      const started = await session.player.play(buffer, () => {
        if (sessionRef.current === session) {
          setPlayingId(null)
          setMessage('Playback finished.')
        }
      })

      if (sessionRef.current === session && started) {
        setPlayingId(id)
        setMessage('Playing selected track.')
      }
    } catch (error: unknown) {
      if (sessionRef.current === session) {
        setMessage(errorMessage(error))
      }
    }
  }

  function stopPlayback() {
    sessionRef.current?.player.stop()
    setPlayingId(null)
    setMessage('Playback stopped.')
  }

  function cancelAll() {
    const session = sessionRef.current

    if (!session) return

    for (const controller of session.controllers.values()) {
      controller.abort()
    }

    session.queue.cancelAll()

    setMessage(
      'Cancelled pending preparation. Ready tracks remain available.',
    )
  }

  function clearTracks() {
    const session = sessionRef.current

    if (session) {
      session.player.stop()

      for (const controller of session.controllers.values()) {
        controller.abort()
      }

      session.queue.cancelAll()
      session.buffers.clear()
    }

    setPlayingId(null)
    setTracks([])
    setMessage('Tracks cleared.')
  }

  return (
    <section
      className="overview audio-page"
      aria-labelledby="audio-title"
    >
      <h2 id="audio-title">FIFO audio queue</h2>

      <p>
        Add several audio files. Downloads and decoding run one at
        a time in FIFO order. Play any track after it becomes ready.
      </p>

      <div className="audio-file-picker">
        <label htmlFor={inputId}>Choose audio files</label>

        <input
          id={inputId}
          type="file"
          accept="audio/*"
          multiple
          aria-describedby={hintId}
          onChange={(event) => {
            const files = Array.from(
              event.currentTarget.files ?? [],
            )

            event.currentTarget.value = ''
            addFiles(files)
          }}
        />

        <p id={hintId}>
          Up to {MAX_TRACKS} tracks, 10 MB per file. Use short audio
          clips for this demonstration.
        </p>
      </div>

      <div className="audio-bin-control">
        <label htmlFor={binsId}>Frequency bins</label>

        <select
          id={binsId}
          value={frequencyBins}
          onChange={(event) => {
            const bins: FrequencyBins =
              event.target.value === '512' ? 512 : 256

            sessionRef.current?.player.setFrequencyBins(bins)
            setFrequencyBins(bins)
          }}
        >
          <option value={256}>256 bins · FFT size 512</option>
          <option value={512}>512 bins · FFT size 1024</option>
        </select>
      </div>

      <div className="audio-actions">
        <button
          type="button"
          onClick={stopPlayback}
          disabled={playingId === null}
        >
          Stop playback
        </button>

        <button
          type="button"
          onClick={cancelAll}
          disabled={
            !tracks.some(
              (track) => track.status === 'preparing',
            )
          }
        >
          Cancel preparation
        </button>

        <button
          type="button"
          onClick={clearTracks}
          disabled={tracks.length === 0}
        >
          Clear tracks
        </button>
      </div>

      <p role="status">{message}</p>

      <AudioVisualizer
        analyser={analyser}
        isPlaying={playingId !== null}
        bins={frequencyBins}
      />

      {tracks.length === 0 ? (
        <p>No tracks added.</p>
      ) : (
        <ol className="audio-track-list">
          {tracks.map((track) => (
            <li key={track.id} className="audio-track">
              <div className="audio-track-details">
                <strong>{track.name}</strong>

                <span>
                  {statusLabels[track.status]}

                  {track.duration !== undefined
                    ? ` · ${formatDuration(track.duration)}`
                    : ''}

                  {playingId === track.id ? ' · Playing' : ''}
                </span>

                {track.error && (
                  <span className="audio-error">
                    {track.error}
                  </span>
                )}
              </div>

              {track.status === 'preparing' && (
                <button
                  type="button"
                  aria-label={`Cancel ${track.name}`}
                  onClick={() => {
                    sessionRef.current?.controllers
                      .get(track.id)
                      ?.abort()
                  }}
                >
                  Cancel
                </button>
              )}

              {track.status === 'ready' && (
                <button
                  type="button"
                  aria-label={`Play ${track.name}`}
                  aria-pressed={playingId === track.id}
                  onClick={() => {
                    void playTrack(track.id)
                  }}
                >
                  {playingId === track.id
                    ? 'Restart'
                    : 'Play'}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}