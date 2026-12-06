/** Hand-drawn line icons (inline SVG, no icon font to download). */
import type { ActivityId } from '../lib/activities'

const common = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function ExerciseIcon({ id }: { id: ActivityId }) {
  switch (id) {
    case 'pushup':
      return (
        <svg {...common}>
          <circle cx="5" cy="9" r="2" />
          <path d="M7 10l12 3M9 11l-1 5M20 16H3" />
        </svg>
      )
    case 'situp':
      return (
        <svg {...common}>
          <circle cx="9" cy="6" r="2" />
          <path d="M10 8l3 7h6M13 15l3 4M3 19h18" />
        </svg>
      )
    case 'jumpingjack':
      return (
        <svg {...common}>
          <circle cx="12" cy="4.5" r="2" />
          <path d="M12 7v7M12 9l-6-5M12 9l6-5M12 14l-4 7M12 14l4 7" />
        </svg>
      )
    case 'lsit':
      return (
        <svg {...common}>
          <circle cx="7" cy="4" r="2" />
          <path d="M7 6v8h13M7 9l-3 5v4M7 9l3 5v4M2 18h10" />
        </svg>
      )
    case 'frontlever':
      return (
        <svg {...common}>
          <path d="M2 3h8M6 3v5" />
          <circle cx="4" cy="10" r="2" />
          <path d="M6 9h16" />
        </svg>
      )
    case 'planche':
      return (
        <svg {...common}>
          <circle cx="4" cy="8" r="2" />
          <path d="M6 9h16M9 9v9M7 18h4" />
        </svg>
      )
    case 'tuckplanche':
      return (
        <svg {...common}>
          <circle cx="4" cy="8" r="2" />
          <path d="M6 9h8l-4 3h6M9 9v9M7 18h4" />
        </svg>
      )
    case 'advtuckplanche':
      return (
        <svg {...common}>
          <circle cx="4" cy="8" r="2" />
          <path d="M6 9h10v5h5M9 9v9M7 18h4" />
        </svg>
      )
    case 'handstand':
      return (
        <svg {...common}>
          <path d="M12 2v13" />
          <circle cx="12" cy="17" r="2" />
          <path d="M12 13l-4 8M12 13l4 8M5 21h14" />
        </svg>
      )
    case 'humanflag':
      return (
        <svg {...common}>
          <path d="M4 2v20" />
          <path d="M4 7l5 4M4 15l5-4" />
          <circle cx="11" cy="11" r="2" />
          <path d="M13 11h9" />
        </svg>
      )
    case 'pullup':
      return (
        <svg {...common}>
          <path d="M3 3h18M8 3v4l4 3 4-3V3" />
          <circle cx="12" cy="12" r="2" />
          <path d="M12 14v5M10 21l2-2 2 2" />
        </svg>
      )
  }
}

export function TabIcon({ name }: { name: 'session' | 'history' | 'settings' | 'guide' }) {
  switch (name) {
    case 'session':
      return (
        <svg {...common}>
          <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />
        </svg>
      )
    case 'history':
      return (
        <svg {...common}>
          <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />
        </svg>
      )
    case 'settings':
      return (
        <svg {...common}>
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
          <circle cx="16" cy="6" r="2" />
          <circle cx="10" cy="12" r="2" />
          <circle cx="18" cy="18" r="2" />
        </svg>
      )
    case 'guide':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5h0" />
        </svg>
      )
  }
}

export function CloseIcon() {
  return (
    <svg {...common}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function SwitchCameraIcon() {
  return (
    <svg {...common}>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <path d="M9 13a3 3 0 0 1 5-2M15 13a3 3 0 0 1-5 2M14 9v2h-2M10 17v-2h2" />
    </svg>
  )
}
