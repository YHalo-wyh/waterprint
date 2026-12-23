import { onBeforeUnmount, provide, ref, type InjectionKey, type Ref } from 'vue'

export const calendarTune: InjectionKey<{
  enabled: Ref<boolean>
  playing: Ref<boolean>
  play: (onBeat: (progress: number) => void) => void
}> = Symbol('calendarTune')

// 《我爱洗澡》旋律节选。每组是 MIDI 音高与八分音符拍数，点击决定下一音的起点。
const melody = [
  [70, 2],
  [70, 1],
  [70, 1],
  [70, 2],
  [69, 1],
  [67, 1],
  [69, 2],
  [69, 1],
  [69, 1],
  [69, 2],
  [67, 1],
  [65, 1],
  [67, 2],
  [67, 2],
  [67, 2],
  [70, 2],
  [67, 2],
  [67, 2],
  [65, 3],
] as const
const gesture = '[role=slider],input[type=range],.ripple-print,.almanac,.island,.dial,.tide-glass,.paper-turn'

export function useDrops() {
  const Mixer =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  const supported = !!Mixer
  const enabled = ref(supported && localStorage.getItem('waterprint-muted') !== '1')
  let context: AudioContext | undefined
  let index = 0

  function playNote(i: number, rich: boolean) {
    if (!enabled.value || document.hidden || !Mixer) return
    try {
      const audio = (context ??= new Mixer())
      if (audio.state !== 'running') {
        void audio.resume().catch(() => {
          if (context === audio) enabled.value = false
        })
      }
      const [midi, beats] = melody[i]
      const hz = 440 * 2 ** ((midi - 69) / 12)
      const t = audio.currentTime
      // A short rising transient gives way to the actual sung pitch.
      function voice(pitch: number, volume: number, length: number) {
        const osc = audio.createOscillator()
        const gain = audio.createGain()
        osc.frequency.setValueAtTime(pitch * 0.77, t)
        osc.frequency.exponentialRampToValueAtTime(pitch * 1.025, t + 0.014)
        osc.frequency.exponentialRampToValueAtTime(pitch, t + 0.042)
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(volume, t + 0.008)
        gain.gain.exponentialRampToValueAtTime(volume * 0.38, t + length * 0.34)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
        osc.connect(gain).connect(audio.destination)
        osc.start(t)
        osc.stop(t + length + 0.01)
      }
      voice(hz, rich ? 0.072 : 0.05, 0.16 + (beats * 30) / 136)
      voice(hz * 2.02, rich ? 0.029 : 0.018, 0.15)
    } catch {
      enabled.value = false
    }
  }
  const playing = ref(false)
  let timer = 0
  function stopTune() {
    clearTimeout(timer)
    playing.value = false
  }
  function drop(rich = false) {
    stopTune()
    if (enabled.value && !document.hidden) playNote(index++ % melody.length, rich)
  }
  function play(onBeat: (progress: number) => void) {
    if (playing.value) return stopTune()
    playing.value = true
    let i = 0
    let next = performance.now()
    function beat() {
      if (!enabled.value || document.hidden || i >= melody.length) return stopTune()
      playNote(i, true)
      onBeat(i / (melody.length - 1))
      next += (melody[i++][1] * 30000) / 136
      timer = window.setTimeout(beat, Math.max(0, next - performance.now()))
    }
    beat()
  }
  provide(calendarTune, { enabled, playing, play })

  function toggleSound() {
    stopTune()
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
    if (
      !(target instanceof Element) ||
      target.closest('[data-mute], [data-tune], .login-dialog, .consent-dialog, :disabled')
    )
      return

    // A tap on a draggable control fires both pointerup and click. Play it once.
    const surface = target.closest(gesture)
    if (event instanceof PointerEvent && event.type === 'pointerup') {
      if (event.isPrimary && event.button === 0 && surface) drop(true)
    } else if (event instanceof KeyboardEvent) {
      if (
        target.matches('[role=slider],input[type=range],.paper-turn') &&
        /^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(event.key)
      )
        drop(true)
    } else if (event.type === 'change') {
      if (target.matches('select')) drop()
    } else if (event instanceof MouseEvent) {
      if (surface && event.detail > 0) return
      if (target.closest('button,a,summary,.backdrop')) {
        drop(!!target.closest('.friend,.mascot,.season-button,.molecules,.wish,.start,.paper-turn'))
      }
    }
  }
  onBeforeUnmount(() => {
    stopTune()
    void context?.close()
  })
  return { supported, enabled, toggleSound, interact, drop, stopTune }
}
