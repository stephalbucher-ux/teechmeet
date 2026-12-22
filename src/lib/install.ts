// Installation de l'appli sur le téléphone ou l'ordinateur (sans store).
import { useSyncExternalStore } from 'react'
import { api } from './api'

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type Platform = 'ios' | 'ios-in-app' | 'android' | 'android-in-app' | 'mac-safari' | 'desktop'

const ua = navigator.userAgent
// Un iPad récent se présente comme un Mac : seul l'écran tactile les distingue.
const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)

function detectPlatform(): Platform {
  // Navigateurs intégrés (Facebook, Instagram, certaines messageries) : ils ne savent pas installer.
  const inApp = /FBAN|FBAV|Instagram/.test(ua)
  if (isIos) return inApp || !/Safari\//.test(ua) ? 'ios-in-app' : 'ios'
  if (/Android/.test(ua)) return inApp || /; wv\)/.test(ua) ? 'android-in-app' : 'android'
  if (/Macintosh/.test(ua) && /Version\/.*Safari\//.test(ua)) return 'mac-safari'
  return 'desktop'
}

export const platform = detectPlatform()
export const isPhone = platform !== 'desktop' && platform !== 'mac-safari'
export const isStandalone = window.matchMedia('(display-mode: standalone)').matches
  || (navigator as { standalone?: boolean }).standalone === true
export const isIosApp = isIos && isStandalone

/** Jamais dans l'appli déjà installée, ni sur une démo en ligne (on installerait la mauvaise adresse). */
export const canOffer = !isStandalone && (!api.demo || import.meta.env.DEV)

const SNOOZE_KEY = 'teachmeet-install-later'
const INSTALLED_KEY = 'teachmeet-installed'
const SNOOZE_DAYS = 7

// Le stockage peut être refusé (navigation privée) : la proposition s'affiche alors à chaque visite.
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* ignoré */ } }

let promptEvent: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const setPromptEvent = (e: InstallPromptEvent | null) => { promptEvent = e; listeners.forEach((l) => l()) }

// Sur Android, l'appli installée partage ce stockage avec le navigateur : on s'en souvient.
if (isStandalone) write(INSTALLED_KEY, '1')

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  // Le navigateur n'envoie cet événement que si l'appli n'est pas (ou plus) installée.
  try { localStorage.removeItem(INSTALLED_KEY) } catch { /* ignoré */ }
  setPromptEvent(e as InstallPromptEvent)
})
window.addEventListener('appinstalled', () => { write(INSTALLED_KEY, '1'); setPromptEvent(null) })

/** Vrai quand le navigateur accepte d'ouvrir sa fenêtre d'installation. */
export function useCanPrompt() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l) } },
    () => promptEvent !== null,
  )
}

export async function promptInstall(): Promise<boolean> {
  const e = promptEvent
  if (!e) return false
  await e.prompt()
  const { outcome } = await e.userChoice
  setPromptEvent(null) // l'événement ne sert qu'une fois
  return outcome === 'accepted'
}

export const snooze = () => write(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86_400_000))
export const isSnoozed = () => Number(read(SNOOZE_KEY) ?? 0) > Date.now()
export const isInstalled = () => read(INSTALLED_KEY) === '1'
