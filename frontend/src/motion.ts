// Include landscape phones even when the layout is wider than the mobile breakpoint.
export const mobileViewport = matchMedia('(max-width: 760px), (pointer: coarse)')

export function defaultReducedMotion() {
  return !mobileViewport.matches && matchMedia('(prefers-reduced-motion: reduce)').matches
}
