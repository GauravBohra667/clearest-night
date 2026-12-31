/** Red night mode: everything on screen in red only, to protect night vision. */
import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'clearest-night:red'
const listeners = new Set<() => void>()

const isRed = () => document.documentElement.hasAttribute('data-red')

function apply(on: boolean): void {
  document.documentElement.toggleAttribute('data-red', on)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', on ? '#000000' : '#060b0a')
}

/** Call before the first paint, so there's no flash of other colours. */
export function startRedMode(): void {
  try {
    apply(localStorage.getItem(STORAGE_KEY) === 'on')
  } catch {
    // Storage blocked: start in the normal colours.
  }
}

export function setRedMode(on: boolean): void {
  apply(on)
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  } catch {
    // It lasts until the page is closed.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useRedMode = (): boolean => useSyncExternalStore(subscribe, isRed)
