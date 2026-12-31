import { useEffect, useRef } from 'react'
import { planScene, type Scene } from './pixels'
import { useRedMode } from './redMode'

/** Milliseconds between frames. Slow on purpose: it looks like an old game and is easy on the battery. */
const FRAME = 100

/** The pixel-art sky behind the answer. Only decoration, apart from having as many clouds as the forecast. */
export function PixelSky({ cloud }: { cloud: number }) {
  const red = useRedMode()
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current!
    const ctx = element.getContext('2d')
    if (!ctx) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    let scene: Scene | null = null
    const layers = { back: document.createElement('canvas'), front: document.createElement('canvas') }
    let inView = true
    let timer = 0

    const paint = (time?: number) => {
      if (!scene) return
      ctx.drawImage(layers.back, 0, 0)
      scene.moving(ctx, time)
      ctx.drawImage(layers.front, 0, 0)
      if (time !== undefined) scene.life(ctx, time)
    }
    // Move only when someone can see it and hasn't asked for less motion.
    const start = () => {
      clearInterval(timer)
      if (still.matches) paint()
      else if (inView && !document.hidden) timer = window.setInterval(() => paint(performance.now() / 1000), FRAME)
    }
    const build = () => {
      const { clientWidth, clientHeight } = element
      const size = clientWidth < 700 ? 3 : 4
      const width = Math.ceil(clientWidth / size)
      const height = Math.ceil(clientHeight / size)
      if (width === 0 || height === 0) return
      const column = Math.min(clientWidth, 1100) / size
      scene = planScene(width, height, { cloud, red, quiet: [(width - column) / 2, (width + column) / 2] })
      for (const layer of [element, layers.back, layers.front]) {
        layer.width = width
        layer.height = height
      }
      scene.back(layers.back.getContext('2d')!)
      scene.front(layers.front.getContext('2d')!)
      paint(still.matches ? undefined : performance.now() / 1000)
    }

    build()
    start()
    const resized = new ResizeObserver(build)
    resized.observe(element)
    const seen = new IntersectionObserver(([entry]) => {
      inView = entry!.isIntersecting
      start()
    })
    seen.observe(element)
    still.addEventListener('change', start)
    document.addEventListener('visibilitychange', start)
    return () => {
      clearInterval(timer)
      resized.disconnect()
      seen.disconnect()
      still.removeEventListener('change', start)
      document.removeEventListener('visibilitychange', start)
    }
  }, [cloud, red])
  return <div className="scene" aria-hidden="true"><canvas ref={canvas} /></div>
}
