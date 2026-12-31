import { useEffect, useRef } from 'react'
import { paintScene } from './pixels'
import { useRedMode } from './redMode'

/** The pixel-art sky behind the answer. Only decoration, apart from having as many clouds as the forecast. */
export function PixelSky({ cloud }: { cloud: number }) {
  const red = useRedMode()
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current!
    const paint = () => {
      const { clientWidth, clientHeight } = element
      const size = clientWidth < 700 ? 3 : 4
      const width = Math.ceil(clientWidth / size)
      const height = Math.ceil(clientHeight / size)
      const ctx = element.getContext('2d')
      if (!ctx || width === 0 || height === 0) return
      element.width = width
      element.height = height
      const column = Math.min(clientWidth, 1100) / size
      paintScene(ctx, width, height, { cloud, red, quiet: [(width - column) / 2, (width + column) / 2] })
    }
    paint()
    const watcher = new ResizeObserver(paint)
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [cloud, red])
  return (
    <div className="scene" aria-hidden="true">
      <canvas ref={canvas} />
      <i /><i /><i /><i /><i /><i />
      <b />
    </div>
  )
}
