import { chapters, chapterAt, media, duration, wrap } from './story'

export type View = {
  chapter: number
  pending: number | null
  hide: boolean
  paused: boolean
  ready: boolean
  still: boolean
}
const smooth = (n: number) => {
  const u = Math.min(1, Math.max(0, n))
  return u * u * (3 - 2 * u)
}

export const initial: View = {
  chapter: 0,
  pending: null,
  hide: false,
  paused: false,
  ready: false,
  still: false,
}

export type Bookmark = { chapter: number; paused: boolean; time?: number }

// One uninterrupted take for auto run. Only the spare player ever seeks on input.
export class Journey {
  view = { ...initial }
  players: HTMLVideoElement[]
  front = 0
  energy = 0
  wave = 0
  elapsed = 0
  tint = 0
  blocked = false
  presented = false
  private last = 0
  private frame = 0
  private disposed = false
  private sprint = -1
  private waiting = 0
  private boot = performance.now()
  private frames = [0, 0]
  private stamps = [0, 0]
  private root: HTMLElement
  private update: (v: View) => void

  constructor(
    root: HTMLElement,
    tall: boolean,
    reduced: boolean,
    bookmark: Bookmark,
    update: (v: View) => void,
  ) {
    const { chapter, paused, time } = bookmark
    this.root = root
    this.update = update
    this.players = Array.from(root.querySelectorAll('video'))
    this.view.chapter = this.tint = chapter
    this.view.paused = paused
    this.root.style.setProperty('--energy', '0')
    this.root.style.setProperty('--flare', '0')
    this.update({ ...this.view })
    if (reduced) {
      this.fallback()
      return
    }
    const lite = window.innerWidth * devicePixelRatio <= 1366 || navigator.hardwareConcurrency <= 4
    const src = media((tall ? 'portrait' : lite ? '720' : '1080') + '.mp4')
    this.players.forEach((player, index) => {
      player.muted = true
      player.loop = true
      player.playsInline = true
      player.preload = index ? 'metadata' : 'auto'
      player.src = src
      player.onerror = () => this.fallback()
      const onFrame: VideoFrameRequestCallback = (_, { mediaTime }) => {
        this.stamps[index] = mediaTime
        this.frames[index] = player.requestVideoFrameCallback(onFrame)
      }
      if (player.requestVideoFrameCallback)
        this.frames[index] = player.requestVideoFrameCallback(onFrame)
    })
    const video = this.active
    video.currentTime = time ?? chapters[chapter].entry
    this.play()
    document.addEventListener('visibilitychange', this.sync)
    this.frame = requestAnimationFrame(this.tick)
  }

  get active() {
    return this.players[this.front]
  }
  get spare() {
    return this.players[1 - this.front]
  }
  get stopped() {
    return this.view.paused || document.hidden || this.blocked || this.view.still
  }
  get target() {
    return this.view.pending ?? this.view.chapter
  }
  bookmark(): Bookmark {
    return {
      chapter: this.target,
      paused: this.view.paused && !this.view.still,
      time:
        this.view.pending === null && !this.view.still && this.view.ready
          ? this.active.currentTime
          : undefined,
    }
  }
  private set(patch: Partial<View>) {
    if (!Object.keys(patch).some((k) => patch[k as keyof View] !== this.view[k as keyof View])) return
    Object.assign(this.view, patch)
    this.update({ ...this.view })
  }
  private play() {
    const player = this.active
    if (this.stopped || !player.paused) return
    player.play().catch((error) => {
      if (this.disposed || player !== this.active || error.name === 'AbortError') return
      if (error.name === 'NotAllowedError') this.set({ paused: true })
      else this.fallback()
    })
  }
  private sync = () => {
    this.last = 0
    if (this.stopped) this.active.pause()
    else this.play()
  }
  block(on: boolean) {
    this.blocked = on
    this.sync()
  }
  toggle() {
    if (this.view.still) return
    this.set({ paused: !this.view.paused })
    this.sync()
  }
  select(index: number) {
    const chapter = wrap(index)
    if (this.view.still) {
      this.set({ chapter })
      return
    }
    if (chapter === this.target) return
    this.reset()
    if (chapter === this.view.chapter) {
      this.set({ pending: null })
      return
    }
    this.tint = chapter
    this.waiting = 0
    this.set({ pending: chapter })
    this.spare.currentTime = this.view.paused ? chapters[chapter].poster : chapters[chapter].entry
    this.spare.preload = 'auto'
  }
  private reset() {
    this.sprint = -1
    this.active.playbackRate = 1
    this.energy = this.wave = 0
    this.spare.pause()
  }
  private swap(chapter: number) {
    this.active.pause()
    this.active.playbackRate = 1
    this.front = 1 - this.front
    this.stamps[this.front] = this.active.currentTime
    this.active.playbackRate = this.view.paused ? 1 : 1.55
    this.set({ chapter, pending: null, ready: true })
    this.play()
  }
  private tick = (now: number) => {
    if (this.disposed || this.view.still) return
    this.frame = requestAnimationFrame(this.tick)
    const dt = this.last ? Math.min(0.08, (now - this.last) / 1000) : 0
    this.last = now
    if (this.blocked || document.hidden) return
    const pending = this.view.pending
    if (pending !== null) {
      const ready = this.spare.readyState >= 2 && !this.spare.seeking
      this.waiting += dt
      if (ready && (this.view.paused || this.sprint < 0)) {
        if (this.view.paused) {
          this.reset()
          this.swap(pending)
        } else {
          this.sprint = 0
        }
      } else if (!ready && this.waiting > 9) {
        this.fallback()
        return
      }
    }
    if (!this.view.paused) {
      this.elapsed += dt
      if (this.sprint >= 0) {
        this.sprint += dt
        const t = this.sprint
        if (t >= 0.64 && this.view.pending !== null) this.swap(this.view.pending)
        this.energy = smooth(t / 0.41) * (1 - smooth((t - 0.68) / 0.55))
        this.wave = smooth((t - 0.36) / 0.59)
        const speed =
          t < 0.64
            ? 1 + 1.8 * smooth(t / 0.4)
            : 1.55 - 0.73 * smooth((t - 0.64) / 0.4) + 0.18 * smooth((t - 1.04) / 0.56)
        this.active.playbackRate = Math.round(speed * 100) / 100
        if (t >= 1.6) this.reset()
      }
    }
    const player = this.active
    if (!this.view.ready && !player.seeking && player.readyState >= 2) this.set({ ready: true })
    if (!this.view.ready && now - this.boot > 12000) return this.fallback()
    if (!this.view.ready) return
    const stamp = this.stamps[this.front]
    const time = Math.abs(stamp - player.currentTime) < 0.12 ? stamp : player.currentTime
    const id = this.view.pending === null ? chapterAt(time) : this.view.chapter
    const chapter = chapters[id]
    const end = chapters[id + 1]?.start ?? duration
    const progress = Math.max(0, Math.min(1, (time - chapter.start) / (end - chapter.start)))
    this.root.style.setProperty('--progress', String(progress))
    this.root.style.setProperty('--energy', String(this.energy))
    this.root.style.setProperty('--flare', String(Math.pow(Math.sin(this.wave * Math.PI), 4)))
    player.style.opacity = this.view.ready ? '1' : '0'
    this.spare.style.opacity = '0'
    this.set({
      chapter: id,
      hide:
        !this.view.paused &&
        ((this.sprint >= 0 && this.sprint < 0.87) ||
          chapter.hide.some(([a, b]) => time >= a && time < b)),
    })
  }
  private fallback() {
    if (this.disposed) return
    this.players.forEach((p) => {
      p.pause()
      p.style.opacity = '0'
    })
    this.root.style.setProperty('--progress', '1')
    this.root.style.setProperty('--energy', '0')
    this.root.style.setProperty('--flare', '0')
    this.set({
      ready: true,
      chapter: this.target,
      still: true,
      paused: true,
      hide: false,
      pending: null,
    })
  }
  destroy() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    document.removeEventListener('visibilitychange', this.sync)
    this.players.forEach((player, i) => {
      if (this.frames[i]) player.cancelVideoFrameCallback(this.frames[i])
      player.onerror = null
      player.pause()
      player.removeAttribute('src')
      player.load()
    })
  }
}
