import { create } from 'zustand'
const query = matchMedia('(prefers-color-scheme: dark)')
const key = 'applepai-theme'
function read() {
  try {
    return localStorage.getItem(key) || 'system'
  } catch {
    return 'system'
  }
}
function apply(mode) {
  const dark = mode === 'system' ? query.matches : mode === 'dark'
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.style.removeProperty('background-color')
  return { mode, dark }
}
export const useUI = create((set) => ({
  ...apply(read()),
  setMode(mode) {
    try {
      localStorage.setItem(key, mode)
    } catch {}
    set(apply(mode))
  },
}))
query.addEventListener('change', () => {
  if (useUI.getState().mode === 'system') useUI.setState(apply('system'))
})
window.addEventListener('storage', (event) => {
  if (event.key === key) useUI.setState(apply(read()))
})
