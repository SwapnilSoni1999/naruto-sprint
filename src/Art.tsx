export function Mark() {
  return (
    <svg viewBox="0 0 52 43" fill="none" aria-hidden>
      <path
        d="M47 3 35.5 12.5M35.5 12.5C26 8 18 12 14 20L4.5 37 21 35.6C31 42 44 34 42 23.5 40 13 27 14 24.5 21c-2 5.7 4 9.8 8 6.4 1.9-1.7 1.3-4.2-.5-4.9"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
const icons = {
  next: 'M4 12h16m-7-7 7 7-7 7',
  prev: 'M20 12H4m7 7-7-7 7-7',
  arrow: 'M5 19 19 5M6 5h13v13',
  close: 'm5 5 14 14M19 5 5 19',
  menu: 'M3 8h18M3 16h18',
  expand: 'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
  shrink: 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
  pause: 'M8 5v14m8-14v14',
  play: 'M7 4v16l13-8z',
  down: 'M5 9l7 7 7-7',
}
export function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      aria-hidden
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={name === 'pause' ? 3.6 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  )
}

export function Brush() {
  return (
    <svg className="brush" aria-hidden viewBox="0 0 370 32" preserveAspectRatio="none">
      <path d="M7 22 0 21 65 13 22 15C135 1 251-2 332 6l-19 .5 52 6-66-2 36 3C235 8 121 15 35 28l6-3-30 5 15-5-19 2 8-4z" />
      <path d="M41 30Q172 7 296 15 152 14 41 30M150 6Q239-3 322 3 231-1 150 6M310 14l40 2-12-2z" />
    </svg>
  )
}

export function Emblem({ id }: { id: number }) {
  return (
    <svg
      width="49"
      height="40"
      viewBox="0 0 52 42"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {id === 0 && (
        <path d="M13 25a13 13 0 0 1 26 0M26 2v5M10 8l4 4m28-4-4 4M3 17l4 2m42-2-4 2M3 26h46M9 31h26m5 0h4M18 36h19M23 40h7" />
      )}
      {id === 1 && (
        <path d="M4 6q22 5 44 0l-3 5q-19 4-38 0zM6 20h40M13 12l-2 26m7-26-2 26m18-26 2 26m3-26 2 26M9 38h9m16 0h9M26 14v6" />
      )}
      {id === 2 && (
        <path d="M3 33 20 9l16 24zm25-13 6-8 15 21H36M12 21l5-1 3 3 3-4 5 2M10 38h31M29 8a6 6 0 0 1 12 4" />
      )}
      {id === 3 && (
        <path d="M26 1v4m-9 0h18v4H17zM17 9c-9 5-9 16 0 21h18c9-5 9-16 0-21M21 9q-7 10 0 21m10-21q7 10 0 21M17 30h18v4H17zM26 34v7m-3-2v2m6-2v2" />
      )}
    </svg>
  )
}
