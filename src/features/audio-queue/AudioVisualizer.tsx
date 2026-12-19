import { useEffect, useRef } from 'react'

interface AudioVisualizerProps {
  analyser: AnalyserNode | null
  isPlaying: boolean
  bins: 256 | 512
}

export function AudioVisualizer({
  analyser,
  isPlaying,
  bins,
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fpsRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')

    if (!canvas || !context) return

    let frameId: number | null = null
    let frameCount = 0
    let measurementStart = performance.now()

    const width = canvas.width
    const height = canvas.height

    function drawBackground() {
      if (!context) return

      context.fillStyle = '#101827'
      context.fillRect(0, 0, width, height)
    }

    drawBackground()

    if (fpsRef.current) {
      fpsRef.current.textContent = '—'
    }

    if (!analyser || !isPlaying) {
      context.fillStyle = '#ffffff'
      context.font = '24px Arial, sans-serif'
      context.textAlign = 'center'

      context.fillText(
        'Play a ready track to view its frequency spectrum.',
        width / 2,
        height / 2,
      )

      return
    }

    // Allocate once when the effect starts.
    const frequencyData = new Uint8Array(analyser.frequencyBinCount)

    function draw(timestamp: number) {
      if (!context || !analyser) return

      analyser.getByteFrequencyData(frequencyData)
      drawBackground()

      const slotWidth = width / frequencyData.length
      const barWidth = Math.max(1, slotWidth - 1)

      context.fillStyle = '#64d8ff'

      for (let index = 0; index < frequencyData.length; index += 1) {
        const magnitude = frequencyData[index] / 255
        const barHeight = magnitude * (height - 16)

        context.fillRect(
          index * slotWidth,
          height - barHeight,
          barWidth,
          barHeight,
        )
      }

      frameCount += 1

      const elapsed = timestamp - measurementStart

      // Update the DOM counter about once per second.
      // Animation does not update React state.
      if (elapsed >= 1000) {
        const fps = Math.round((frameCount * 1000) / elapsed)

        if (fpsRef.current) {
          fpsRef.current.textContent = String(fps)
        }

        frameCount = 0
        measurementStart = timestamp
      }

      frameId = requestAnimationFrame(draw)
    }

    frameId = requestAnimationFrame(draw)

    return () => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId)
      }
    }
  }, [analyser, isPlaying, bins])

  return (
    <section
      className="audio-visualizer"
      aria-labelledby="visualizer-title"
    >
      <h3 id="visualizer-title">Frequency spectrum</h3>

      <p id="visualizer-description">
        {bins} frequency bins, displayed from lower frequencies on the
        left to higher frequencies on the right. Bar height represents
        relative signal magnitude.
      </p>

      <canvas
        ref={canvasRef}
        className="audio-canvas"
        width={1024}
        height={256}
        role="img"
        aria-label="Live audio frequency spectrum"
        aria-describedby="visualizer-description"
      >
        A graphical frequency spectrum is displayed while audio is playing.
      </canvas>

      <p className="audio-frame-rate">
        Render rate: <span ref={fpsRef}>—</span> frames/s
      </p>
    </section>
  )
}