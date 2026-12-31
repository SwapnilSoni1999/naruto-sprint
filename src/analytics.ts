import { useEffect, useState } from 'react'
import { chapters } from './story'

const id = import.meta.env.VITE_GTM_CONTAINER_ID?.trim()
export const analyticsAvailable =
  import.meta.env.PROD &&
  location.origin === 'https://naruto.10xdev.me' &&
  /^GTM-[A-Z0-9]+$/.test(id ?? '')

const preference = 'naruto.analytics'
const google = window as Window & {
  dataLayer?: IArguments[]
  gtag?: (...args: unknown[]) => void
}
let enabled = false

function readChoice() {
  if (!analyticsAvailable) return
  try {
    const choice = localStorage.getItem(preference)
    if (choice === 'allow' || choice === 'decline') return choice
  } catch {
    // Storage can be blocked. Keep the choice in memory for this visit.
  }
}

function applyChoice(allow: boolean) {
  if (!analyticsAvailable || enabled === allow) return
  enabled = allow
  if (!allow) {
    google.gtag?.('consent', 'update', { analytics_storage: 'denied' })
    for (const cookie of document.cookie.split('; ')) {
      const name = cookie.split('=')[0]
      if (name === 'naruto_ga' || name.startsWith('naruto_ga_')) {
        document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${location.hostname}; Secure`
      }
    }
    // Unload the container, including any listeners it registered.
    location.reload()
    return
  }

  // The supplied container already configures GA4 and sends its own page view.
  google.dataLayer ??= []
  google.gtag = function () {
    google.dataLayer!.push(arguments)
  }
  google.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
  google.gtag('consent', 'update', { analytics_storage: 'granted' })
  google.gtag('set', {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_domain: location.hostname,
    cookie_prefix: 'naruto',
    page_location: location.origin + location.pathname,
  })
  google.gtag('js', new Date())
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://www.googletagmanager.com/gtm.js?id=' + id
  document.head.append(script)
}

export function useAnalytics() {
  const [choice, setChoice] = useState(readChoice)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    if (!analyticsAvailable) return
    const sync = (event: StorageEvent) => {
      if (!event.key || event.key === preference) setChoice(readChoice())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => applyChoice(choice === 'allow'), [choice])
  function choose(value: 'allow' | 'decline') {
    try {
      localStorage.setItem(preference, value)
    } catch {
      // Still honor the choice when persistence is unavailable.
    }
    setChoice(value)
    setEditing(false)
  }
  return {
    showPrompt: analyticsAvailable && (!choice || editing),
    manage: () => setEditing(true),
    choice,
    choose,
  }
}

export function trackChapter(event: 'select_content' | 'chapter_open', index: number) {
  if (!enabled) return
  google.gtag?.('event', event, {
    content_type: 'chapter',
    item_id: chapters[index].title,
  })
}
