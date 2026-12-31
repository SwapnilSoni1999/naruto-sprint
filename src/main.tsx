import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { gsap } from 'gsap'
import { chapters, wrap } from './story'
import { Journey, initial, type Bookmark } from './playback'
import { useStartup } from './startup'
import { analyticsAvailable, trackChapter, useAnalytics } from './analytics'
import { Brush, Emblem, Icon, Mark } from './Art'
import '@fontsource/archivo-black/latin.css'
import '@fontsource-variable/manrope'
import './style.css'

const Cinema = lazy(() => import('./Cinema'))
const tallLayout = '(max-aspect-ratio: 9/10)'
const reduceMotion = '(prefers-reduced-motion: reduce)'

function useMedia(query: string) {
  const [matches, set] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const change = () => set(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [query])
  return matches
}

class NativeFallback extends Component<{ children: ReactNode; lost: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.lost()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

// Keep mouse tracking independent of the renderer so movement over text and
// controls also reaches the camera. Center smoothly when leaving the page.
function useMouseLook(engine: Journey | undefined, native: boolean, enabled: boolean) {
  const aim = useRef({ x: 0, y: 0 })
  useEffect(() => {
    if (!engine || !enabled) return
    const set = (x: number, y: number) => {
      aim.current.x = x
      aim.current.y = y
      if (native) {
        const dx = -0.052 * x
        const dy = 0.04 * y
        const scale = 1 + 2 * Math.max(Math.abs(dx), Math.abs(dy))
        for (const video of engine.players) {
          video.style.transform = `translate(${dx * 100}%, ${dy * 100}%) scale(${scale})`
        }
      }
    }
    const reset = () => set(0, 0)
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return reset()
      // A steeper response near center, easing into the limits at either edge.
      const curve = (v: number) => v * (1.45 - 0.45 * v * v)
      set(curve((2 * event.clientX) / innerWidth - 1), curve(1 - (2 * event.clientY) / innerHeight))
    }
    window.addEventListener('pointermove', move)
    document.documentElement.addEventListener('pointerleave', reset)
    window.addEventListener('pointercancel', reset)
    window.addEventListener('blur', reset)
    document.addEventListener('visibilitychange', reset)
    return () => {
      reset()
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', reset)
      window.removeEventListener('pointercancel', reset)
      window.removeEventListener('blur', reset)
      document.removeEventListener('visibilitychange', reset)
    }
  }, [engine, native, enabled])
  return aim.current
}

function RepositoryLink() {
  return (
    <a
      className="repo-link"
      href="https://github.com/SwapnilSoni1999/naruto-sprint"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="View Naruto Sprint on GitHub (opens in a new tab)"
    >
      GitHub <Icon name="arrow" />
    </a>
  )
}

type Panel = 'chapters' | 'menu' | number
function Overlay({
  panel,
  active,
  close,
  go,
  open,
  manageAnalytics,
}: {
  panel: Panel
  active: number
  close: () => void
  go: (id: number) => void
  open: (panel: Panel) => void
  manageAnalytics: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const chapter = typeof panel === 'number' ? chapters[panel] : null
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="panel-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="panel">
        <button className="round close" onClick={close} aria-label="Close">
          <Icon name="close" />
        </button>
        {chapter ? (
          <>
            <p className="kicker">
              <span className="stamp" lang="ja">
                {chapter.symbol}
              </span>
              Chapter {chapter.number}
            </p>
            <h2 id="panel-title">{chapter.title}</h2>
            <div className="story-list">
              {chapter.forms.map((form) => (
                <article key={form.name}>
                  <img src={form.image} alt={form.name + ' on ' + chapter.location} />
                  <div>
                    <h3>{form.name}</h3>
                    <p>{form.body}</p>
                  </div>
                </article>
              ))}
            </div>
            <div className="panel-foot">
              <button className="cta" onClick={() => go(chapter.id)}>
                {chapter.id === active ? 'Back to journey' : 'Run this chapter'}
                <span>
                  <Icon name="arrow" />
                </span>
              </button>
              <button onClick={() => open(wrap(chapter.id + 1))}>
                {chapters[wrap(chapter.id + 1)].title} <Icon name="next" />
              </button>
            </div>
          </>
        ) : panel === 'chapters' ? (
          <>
            <p className="kicker">The Will of Fire</p>
            <h2 id="panel-title">Chapters</h2>
            <div className="chapter-list">
              {chapters.map((c) => (
                <button
                  key={c.id}
                  onClick={() => go(c.id)}
                  aria-current={active === c.id ? 'step' : undefined}
                >
                  <img src={c.thumbnail} alt="" />
                  <b>{c.number}</b>
                  <span>
                    {c.title}
                    <small>{c.location}</small>
                  </span>
                  <Icon name="arrow" />
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="kicker">Naruto</p>
            <h2 id="panel-title">The Will of Fire</h2>
            <div className="menu-list">
              <button onClick={close}>
                Journey <Icon name="arrow" />
              </button>
              <button onClick={() => open('chapters')}>
                Chapters <Icon name="arrow" />
              </button>
              <button onClick={() => open(active)}>
                Explore chapter <Icon name="arrow" />
              </button>
              <button onClick={() => open(3)}>
                Legacy <Icon name="arrow" />
              </button>
              <RepositoryLink />
            </div>
          </>
        )}
        <p className="credit">An unofficial Naruto fan project · Motion from CMU Graphics Lab</p>
        {analyticsAvailable && !chapter && (
          <button className="analytics-settings" onClick={manageAnalytics}>
            Analytics settings
          </button>
        )}
      </div>
    </dialog>
  )
}

function Title({
  id,
  hide,
  open,
  reduced,
  tall,
}: {
  id: number
  hide: boolean
  open: () => void
  reduced: boolean
  tall: boolean
}) {
  const c = chapters[id]
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    const motion = gsap.context(() => {
      if (reduced) return
      gsap.from(node.children, {
        duration: tall ? 0.46 : 0.59,
        delay: 0.04,
        ...(tall ? { y: 10 } : { x: id % 2 ? 30 : -30 }),
        opacity: 0,
        ease: 'power3.out',
        stagger: 0.054,
        clearProps: 'all',
      })
      gsap.from('.brush', {
        duration: 0.55,
        delay: 0.21,
        scaleX: 0,
        transformOrigin: 'left',
        ease: 'power3.out',
      })
    }, node)
    return () => motion.revert()
  }, [id, reduced, tall])
  return (
    <section className={'headline' + (hide ? ' hidden' : '')} ref={ref} inert={hide}>
      <div className="chapter-tag">
        <span>Chapter {c.number}</span>
        <i />
        {c.title}
      </div>
      <h1 className={'type-' + id}>
        {c.lines[0]}
        <br />
        <span>
          {c.lines[1]}
          <Brush />
        </span>
      </h1>
      <p className="description">{c.copy}</p>
      {/* Animate the wrapper so the button's press transition stays independent. */}
      <div>
        <button className="cta" onClick={open}>
          Explore chapter
          <span>
            <Icon name="arrow" />
          </span>
        </button>
      </div>
    </section>
  )
}

function App() {
  const root = useRef<HTMLElement>(null)
  const [engine, setEngine] = useState<Journey>()
  const [view, setView] = useState(initial)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [gl, setGL] = useState(() => {
    const ctx = document.createElement('canvas').getContext('webgl2')
    ctx?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!ctx
  })
  const [full, setFull] = useState(!!document.fullscreenElement)
  const tall = useMedia(tallLayout)
  const reduced = useMedia(reduceMotion)
  const finger = useRef<[number, number] | null>(null)
  const bookmark = useRef<Bookmark>({ chapter: 0, paused: false })
  const id = view.chapter
  const c = chapters[id]

  useLayoutEffect(() => {
    const controller = new Journey(root.current!, tall, reduced, bookmark.current, setView)
    setEngine(controller)
    return () => {
      bookmark.current = controller.bookmark()
      controller.destroy()
    }
  }, [tall, reduced])
  const loading = useStartup(engine, gl, reduced)
  const analytics = useAnalytics()
  const go = useCallback(
    (index: number) => {
      setPanel(null)
      const target = wrap(index)
      if (!engine || target === engine.target) return
      engine.select(target)
      trackChapter('select_content', target)
    },
    [engine],
  )
  useEffect(() => {
    if (typeof panel === 'number') trackChapter('chapter_open', panel)
  }, [panel])
  useLayoutEffect(
    () => engine?.block(panel !== null || (loading && view.ready)),
    [engine, panel, loading, view.ready],
  )
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement)
    const key = (e: KeyboardEvent) => {
      if (loading || panel !== null || !engine || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        go(engine.target + (e.key === 'ArrowRight' ? 1 : -1))
      } else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        if (!e.repeat) engine.toggle()
      }
    }
    document.addEventListener('fullscreenchange', change)
    window.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      window.removeEventListener('keydown', key)
    }
  }, [panel, engine, loading, go])
  function move(dir: number) {
    go((engine?.target ?? id) + dir)
  }
  async function fullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }
  const arrow = (dir: number) => (
    <button
      className="round"
      aria-label={(dir < 0 ? 'Previous' : 'Next') + ' chapter'}
      onClick={() => move(dir)}
    >
      <Icon name={dir < 0 ? 'prev' : 'next'} />
    </button>
  )
  const canvas = engine && view.ready && !view.still && gl
  const aim = useMouseLook(engine, !gl, panel === null && !view.still && !reduced)
  const color = chapters[view.pending ?? id].color
  return (
    <main
      ref={root}
      data-chapter={id}
      data-side={id % 2 ? 'right' : 'left'}
      style={{ '--accent': color } as CSSProperties}
      onTouchStart={(e) => {
        finger.current =
          panel === null && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null
      }}
      onTouchEnd={(e) => {
        if (!finger.current || panel !== null) return
        const dx = e.changedTouches[0].clientX - finger.current[0]
        const dy = e.changedTouches[0].clientY - finger.current[1]
        if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) move(dx < 0 ? 1 : -1)
        finger.current = null
      }}
    >
      <div className="scene" aria-hidden>
        {(view.still || !view.ready) && <img src={tall ? c.tall : c.wide} alt="" />}
        <video muted playsInline loop />
        <video muted playsInline loop />
        {canvas && (
          <div className="canvas">
            <NativeFallback lost={() => setGL(false)}>
              <Suspense fallback={null}>
                <Cinema engine={engine} aim={aim} lost={() => setGL(false)} />
              </Suspense>
            </NativeFallback>
          </div>
        )}
      </div>
      <div className={'grade' + (view.hide ? ' quiet' : '')} />
      <header>
        <button
          className="brand"
          onClick={() => go(0)}
          aria-label="Naruto — The Will of Fire, first chapter"
        >
          <Mark />
          <span>Naruto</span>
        </button>
        <nav aria-label="Main">
          <button className="active" aria-current="page" onClick={() => go(0)}>
            Journey
          </button>
          <button onClick={() => setPanel('chapters')}>Chapters</button>
          <button onClick={() => setPanel(3)}>Legacy</button>
          <RepositoryLink />
        </nav>
        <div className="actions">
          {!view.still && (
            <button
              className="run"
              onClick={() => engine?.toggle()}
              aria-label={view.paused ? 'Resume auto run' : 'Pause auto run'}
            >
              <Icon name={view.paused ? 'play' : 'pause'} />
              <span>{view.paused ? 'Resume' : 'Auto run'}</span>
            </button>
          )}
          {document.fullscreenEnabled && (
            <button
              className="round screen"
              aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
              onClick={fullscreen}
            >
              <Icon name={full ? 'shrink' : 'expand'} />
            </button>
          )}
          <button className="round menu" aria-label="Open menu" onClick={() => setPanel('menu')}>
            <Icon name="menu" />
          </button>
        </div>
      </header>
      {!loading && panel === null && analytics.showPrompt && (
        <aside
          className="analytics-choice"
          aria-label="Analytics preferences"
          onTouchStart={(e) => e.stopPropagation()}
        >
          <p>Allow Google Analytics cookies to measure visits and chapter choices?</p>
          <button
            aria-pressed={analytics.choice === 'decline'}
            onClick={() => analytics.choose('decline')}
          >
            Decline
          </button>
          <button aria-pressed={analytics.choice === 'allow'} onClick={() => analytics.choose('allow')}>
            Allow
          </button>
        </aside>
      )}
      {!loading && (
        <Title
          key={id}
          id={id}
          hide={view.hide}
          open={() => setPanel(id)}
          reduced={reduced}
          tall={tall}
        />
      )}
      <footer>
        <div className="arrows">
          {arrow(-1)}
          {arrow(1)}
        </div>
        <div className="seals" role="group" aria-label="Select a chapter">
          {arrow(-1)}
          {chapters.map((s) => (
            <button
              key={s.id}
              aria-label={'Chapter ' + s.number + ' — ' + s.title}
              aria-current={s.id === id ? 'step' : undefined}
              className={'seal' + (view.pending === s.id ? ' pending' : '')}
              onClick={() => go(s.id)}
            >
              <img src={s.thumbnail} alt="" />
              <svg viewBox="0 0 64 64" aria-hidden>
                <circle cx="32" cy="32" r="30" pathLength="1" />
                <circle className="progress" cx="32" cy="32" r="30" pathLength="1" />
              </svg>
              <span className="hint" aria-hidden>
                {s.title}
              </span>
            </button>
          ))}
          {arrow(1)}
          <span
            className="trail"
            style={{ '--from': id, '--to': view.pending ?? id } as CSSProperties}
          />
        </div>
        <div className="place" key={id}>
          <Emblem id={id} />
          <div>
            <span>{c.location}</span>
            <small>{c.number} &nbsp; / &nbsp; 04</small>
          </div>
        </div>
      </footer>
      {panel !== null && (
        <Overlay
          key={'panel-' + panel}
          panel={panel}
          active={id}
          close={() => setPanel(null)}
          open={setPanel}
          go={go}
          manageAnalytics={() => {
            setPanel(null)
            analytics.manage()
          }}
        />
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
