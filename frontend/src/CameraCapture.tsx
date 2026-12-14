import { useEffect, useRef, useState } from 'react'
import './CameraCapture.css'

export default function CameraCapture({ disabled, onCapture }: { disabled: boolean; onCapture: (file: File) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const session = useRef(0)
  const [phase, setPhase] = useState<'idle' | 'opening' | 'ready' | 'capturing'>('idle')
  const [error, setError] = useState('')

  function stop() {
    session.current += 1
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
    if (video.current) video.current.srcObject = null
    setPhase('idle')
  }

  useEffect(() => {
    // The Finder stays mounted when other modules are selected.
    const check = () => {
      if ((document.hidden || root.current?.closest('[hidden]') || disabled) && (stream.current || phase !== 'idle')) stop()
    }
    const observer = new MutationObserver(check)
    for (let el = root.current?.parentElement; el; el = el.parentElement) {
      observer.observe(el, { attributes: true, attributeFilter: ['hidden'] })
    }
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, 250)
    return () => {
      observer.disconnect()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [disabled, phase])

  useEffect(() => () => {
    session.current += 1
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
  }, [])

  async function open() {
    setError('')
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera access requires HTTPS or localhost and a supported browser. You can still upload a photo.')
      return
    }
    const id = ++session.current
    setPhase('opening')
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      if (id !== session.current || document.hidden || root.current?.closest('[hidden]') || !video.current) {
        media.getTracks().forEach(track => track.stop())
        if (id === session.current) stop()
        return
      }
      stream.current = media
      video.current.srcObject = media
      await video.current.play()
      if (id === session.current) setPhase('ready')
    } catch {
      if (id !== session.current) return
      stop()
      setError('Camera unavailable or permission denied. Check browser permissions or upload a photo instead.')
    }
  }

  async function capture() {
    const frame = video.current
    if (!frame || !frame.videoWidth || !frame.videoHeight || frame.readyState < 2) {
      setError('Camera is not ready yet. Try again.')
      return
    }
    const id = session.current
    setPhase('capturing')
    setError('')
    try {
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 2400 / Math.max(frame.videoWidth, frame.videoHeight))
      canvas.width = Math.max(1, Math.round(frame.videoWidth * scale))
      canvas.height = Math.max(1, Math.round(frame.videoHeight * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unavailable')
      ctx.drawImage(frame, 0, 0, canvas.width, canvas.height)
      let blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
      if (blob && blob.size > 5 * 1024 * 1024) blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.75))
      if (id !== session.current) return
      if (!blob || blob.type !== 'image/jpeg' || !blob.size || blob.size > 5 * 1024 * 1024) throw new Error('Invalid image')
      const file = new File([blob], `component-${Date.now()}.jpg`, { type: 'image/jpeg' })
      stop()
      onCapture(file)
    } catch {
      if (id !== session.current) return
      setPhase('ready')
      setError('Could not capture a valid photo under 5 MB. Try again or upload a photo.')
    }
  }

  return <div className="eb-camera" ref={root}>
    {phase === 'idle' ? <button className="secondary-button" type="button" disabled={disabled} onClick={() => void open()}>Open camera</button> : <>
      <video ref={video} muted playsInline autoPlay aria-label="Live local camera preview" />
      <p className="muted" role="status">{phase === 'opening' ? 'Waiting for camera access…' : phase === 'capturing' ? 'Capturing photo…' : 'Hold the component steady and keep its markings in focus.'}</p>
      <div className="eb-camera-actions">
        <button className="primary-button" type="button" disabled={disabled || phase !== 'ready'} onClick={() => void capture()}>Capture photo</button>
        <button className="secondary-button" type="button" onClick={stop}>Close camera</button>
      </div>
    </>}
    <small className="muted">Camera preview stays on your device. Only the selected photo is submitted when you identify the component.</small>
    {error && <p className="eb-camera-error" role="alert">{error}</p>}
  </div>
}
