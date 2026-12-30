import { useEffect, useState } from 'react'
import type { Journey } from './playback'

// The HTML shell paints before React or the cinema bundle arrives. Keep
// startup progress independent of the bytes buffered for the rest of the film.
export function useStartup(engine: Journey | undefined, gl: boolean, reduced: boolean) {
  const [loading, setLoading] = useState(() => !!document.querySelector('.intro'))
  useEffect(() => {
    const overlay = document.querySelector<HTMLElement>('.intro')
    if (!engine || !overlay || !loading) return
    const label = overlay.querySelector<HTMLElement>('.loading-value')!
    const embers = overlay.querySelector<HTMLElement>('.embers')!
    if (!reduced && !embers.childElementCount) {
      for (let i = 0; i < 58; i++) {
        const spark = document.createElement('i')
        spark.style.left = Math.random() * 100 + '%'
        spark.style.top = 12 + Math.random() * 107 + '%'
        spark.style.animationDuration = 4 + Math.random() * 6 + 's'
        spark.style.animationDelay = -Math.random() * 10 + 's'
        embers.append(spark)
      }
    }

    let artwork = 0
    let fonts = false
    let poster: HTMLImageElement | null = null
    let decoded = false
    let readyAt = 0
    let frame = 0
    let finish = 0
    const seals = document.querySelectorAll<HTMLImageElement>('.seal img')
    for (const img of seals)
      img
        .decode()
        .catch(() => {})
        .then(() => artwork++)
    document.fonts.ready.then(() => {
      fonts = true
    })

    const check = (now: number) => {
      const { ready, still } = engine.view
      if (ready && !readyAt) readyAt = now
      if (still && !poster) {
        poster = document.querySelector<HTMLImageElement>('.scene img')
        poster
          ?.decode()
          .catch(() => {})
          .then(() => {
            decoded = true
          })
      }
      // A slow font, thumbnail or shader must never strand the visitor.
      // After the deadline the already visible native frame can take over.
      const expired = ready && now - readyAt > 2200
      const painted = still ? decoded : ready && (!gl || engine.presented)
      const metadata = still || engine.active.readyState >= 1
      const progress = expired
        ? 100
        : 10 +
          (fonts ? 10 : 0) +
          (seals.length ? Math.round((20 * artwork) / seals.length) : 20) +
          (metadata ? 15 : 0) +
          (ready ? 25 : 0) +
          (painted ? 20 : 0)
      const percent = progress + '%'
      if (label.textContent !== percent) {
        label.textContent = percent
        overlay.setAttribute('aria-valuenow', String(progress))
        overlay.style.setProperty('--amount', String(progress / 100))
      }
      if (progress < 100) {
        frame = requestAnimationFrame(check)
        return
      }
      overlay.classList.add('done')
      finish = window.setTimeout(
        () => {
          overlay.remove()
          document.getElementById('root')!.inert = false
          setLoading(false)
        },
        reduced ? 0 : 650,
      )
    }
    frame = requestAnimationFrame(check)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(finish)
      overlay.classList.remove('done')
    }
  }, [engine, loading, gl, reduced])
  return loading
}
