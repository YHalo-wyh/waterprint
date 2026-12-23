import { onBeforeUnmount, ref } from 'vue'

// Small upward pitch sweeps mimic a droplet. No audio assets or background playback.
export function useDrops() {
  const supported = typeof AudioContext !== 'undefined'
  const enabled = ref(supported && localStorage.getItem('waterprint-muted') !== '1')
  let context: AudioContext | undefined
  let last = -1000
  let index = 0
  function drop(rich = false) {
    if (!enabled.value || document.hidden || performance.now() - last < 90) return
    last = performance.now()
    try {
      const audio = (context ??= new AudioContext())
      if (audio.state === 'suspended')
        void audio.resume().catch(() => {
          enabled.value = false
        })
      const hz = [465, 554, 622, 740, 622, 554][index++ % 6]
      const tone = (delay: number, pitch: number, volume: number) => {
        const t = audio.currentTime + delay
        const osc = audio.createOscillator()
        const gain = audio.createGain()
        osc.frequency.setValueAtTime(pitch * 0.7, t)
        osc.frequency.exponentialRampToValueAtTime(pitch * 1.65, t + 0.052)
        osc.frequency.exponentialRampToValueAtTime(pitch * 1.42, t + 0.22)
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(volume, t + 0.008)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25)
        osc.connect(gain).connect(audio.destination)
        osc.start(t)
        osc.stop(t + 0.26)
      }
      tone(0, hz, rich ? 0.065 : 0.028)
      if (rich) tone(0.086, hz * 1.5, 0.025)
    } catch {
      enabled.value = false
    }
  }
  function toggleSound() {
    enabled.value = !enabled.value
    localStorage.setItem('waterprint-muted', enabled.value ? '0' : '1')
    if (enabled.value) drop(true)
    else if (context) {
      void context.close()
      context = undefined
    }
  }
  function interact(event: Event) {
    const target = event.target
    if (!(target instanceof Element) || target.closest('[data-mute], .login-dialog, .consent-dialog')) return
    if (target.closest('button,a,summary,select,input[type=range],canvas,[role=slider]'))
      drop(!!target.closest('.friend,.mascot,.season-button,.molecule,.wish,.start,.dew-scene'))
  }
  onBeforeUnmount(() => {
    void context?.close()
  })
  return { supported, enabled, toggleSound, interact, drop }
}
