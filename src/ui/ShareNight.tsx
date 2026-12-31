import { useEffect, useMemo, useRef, useState } from 'react'
import type { Place } from '../places/place'
import type { BestHours, NightScore } from '../scoring/week'
import { calendarFile } from '../share/calendar'
import { shareLink } from '../share/link'
import { PICTURE, drawPicture } from '../share/picture'
import { fileName, planFor, sharedName } from '../share/plan'

function download(content: Blob, name: string): void {
  const url = URL.createObjectURL(content)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

interface Props {
  entry: NightScore & { best: BestHours }
  place: Place
  fetchedAt: number
}

/** Take a night away with you: calendar, link or picture. */
export function ShareNight({ entry, place, fetchedAt }: Props) {
  const plan = useMemo(() => planFor(entry, place, fetchedAt), [entry, place, fetchedAt])
  const link = shareLink(window.location.href, place, plan.date)
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const linkBox = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!open) return
    let current = true
    void document.fonts.ready.then(() => {
      const ctx = canvas.current?.getContext('2d')
      if (current && ctx) drawPicture(ctx, plan, window.location.host)
    })
    return () => { current = false }
  }, [open, plan])

  function show() {
    setNotice('')
    setOpen(true)
    dialog.current?.showModal()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setNotice('Link copied.')
    } catch {
      linkBox.current?.select()
      setNotice('Copying is blocked here. The link is selected, so copy it yourself.')
    }
  }

  const picture = () => new Promise<Blob | null>((done) => { canvas.current!.toBlob(done, 'image/png') })

  async function savePicture() {
    const image = await picture()
    if (!image) return setNotice('The picture couldn’t be made.')
    download(image, `${fileName(plan)}.png`)
    setNotice('Picture saved to your downloads.')
  }

  async function send() {
    const image = await picture()
    const files = image ? [new File([image], `${fileName(plan)}.png`, { type: 'image/png' })] : []
    const message = { title: `Stargazing: ${sharedName(place)}`, text: `${plan.headline}. ${plan.score} out of 100.`, url: link }
    try {
      await navigator.share(files.length > 0 && navigator.canShare({ files }) ? { ...message, files } : message)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setNotice('Sharing didn’t work. Copy the link instead.')
    }
  }

  return (
    <div className="take-away">
      <button
        type="button" className="button"
        onClick={() => download(new Blob([calendarFile(plan, link, Date.now())], { type: 'text/calendar;charset=utf-8' }), `${fileName(plan)}.ics`)}
      >
        Add to calendar
      </button>
      <button type="button" className="button" aria-haspopup="dialog" onClick={show}>Share</button>

      <dialog ref={dialog} className="share" aria-labelledby="share-title" onClose={() => setOpen(false)}>
        {open && (
          <>
            <h2 id="share-title">Share this night</h2>
            <div className="share-picture">
              <canvas
                ref={canvas} width={PICTURE.width} height={PICTURE.height} role="img"
                aria-label={`${sharedName(place)}. ${plan.headline}, ${plan.longDate}. ${plan.score} out of 100, ${plan.rating.toLowerCase()}.`}
              />
            </div>
            <label>
              <span>Link</span>
              <input ref={linkBox} type="text" readOnly value={link} onFocus={(event) => event.target.select()} />
            </label>
            <p className="muted">
              Both show the place, and the link holds its position to about 1 km. The link opens this night with the newest
              forecast, so the score may change.
            </p>
            <div className="share-actions">
              <button type="button" className="button" onClick={() => void copy()}>Copy link</button>
              <button type="button" className="button" onClick={() => void savePicture()}>Save picture</button>
              {'share' in navigator && <button type="button" className="button" onClick={() => void send()}>Send to…</button>}
              <button type="button" className="link" onClick={() => dialog.current?.close()}>Close</button>
            </div>
            <p role="status" className="share-notice">{notice}</p>
          </>
        )}
      </dialog>
    </div>
  )
}
