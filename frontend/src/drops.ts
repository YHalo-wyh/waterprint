import { onBeforeUnmount, provide, ref, type InjectionKey, type Ref } from 'vue'

export const calendarTune: InjectionKey<{
  enabled: Ref<boolean>
  playing: Ref<boolean>
  play: (onBeat: (progress: number) => void) => void
}> = Symbol('calendarTune')

type Note = readonly [midi: number, hold: number, step?: number]

const STEP_S = 15 / 136
const STEP_MS = STEP_S * 1000

// 《我爱洗澡》原调（1=♭B，4/4 拍，136 BPM），全曲顺移高八度至 F4–B♭5 以保持水滴音清亮且保留原曲八度层次。
// 每项为 [MIDI 音高, 发声时值(十六分音符), 自动连播步进时值(默认同发声时值)]，点击按顺序推进实音。
const lulala: readonly Note[] = [
  // 噜啦啦 噜啦啦 噜啦噜啦咧 噜啦 噜啦 噜啦 噜啦噜啦咧
  [74, 4],
  [74, 3],
  [77, 1],
  [70, 4],
  [70, 3],
  [74, 1],
  [72, 3],
  [70, 1],
  [72, 3],
  [74, 1],
  [75, 4],
  [72, 3],
  [70, 1],
  [69, 4],
  [65, 4],
  [69, 4],
  [65, 4],
  [70, 3],
  [69, 1],
  [70, 3],
  [72, 1],
  [74, 8],
  // 噜啦啦 噜啦啦 噜啦噜啦咧 噜啦 噜啦 噜啦 咧！
  [74, 4],
  [74, 3],
  [77, 1],
  [70, 4],
  [70, 3],
  [74, 1],
  [72, 3],
  [70, 1],
  [72, 3],
  [74, 1],
  [75, 4],
  [72, 3],
  [70, 1],
  [69, 4],
  [67, 4],
  [65, 4],
  [69, 4],
  [70, 8, 16],
]

const melody: readonly Note[] = [
  // A 段：开篇「噜啦啦」
  ...lulala,
  // B1 段：我爱洗澡乌龟跌倒 嗷嗷嗷嗷 / 小心跳蚤好多泡泡 嗷嗷嗷嗷 / 潜水艇……在祷告 + 上行过门
  [77, 3],
  [74, 1],
  [74, 3],
  [74, 1],
  [74, 3],
  [74, 1],
  [72, 3],
  [70, 5, 8],
  [70, 1],
  [70, 3],
  [72, 1],
  [74, 4],
  [75, 3],
  [75, 1],
  [75, 3],
  [75, 1],
  [77, 3],
  [75, 1],
  [74, 3],
  [72, 5, 8],
  [72, 1],
  [72, 3],
  [74, 1],
  [75, 4],
  [79, 3],
  [79, 1],
  [79, 12],
  [77, 8],
  [77, 4],
  [77, 4],
  [74, 12, 19],
  [65, 1],
  [67, 3],
  [69, 1],
  [70, 3],
  [72, 1],
  [74, 3],
  [75, 1],
  // B2 段：我爱洗澡皮肤好好 嗷嗷嗷嗷 / 戴上浴帽唱唱跳跳 嗷嗷嗷嗷 / 美人鱼……想逃跑 + 上行过门
  [74, 3],
  [74, 1],
  [74, 3],
  [74, 1],
  [74, 3],
  [74, 1],
  [72, 3],
  [70, 5, 8],
  [70, 1],
  [70, 3],
  [72, 1],
  [74, 4],
  [75, 3],
  [75, 1],
  [75, 3],
  [75, 1],
  [77, 3],
  [75, 1],
  [74, 3],
  [72, 5, 8],
  [72, 1],
  [72, 3],
  [74, 1],
  [75, 4],
  [79, 3],
  [79, 1],
  [79, 12],
  [77, 8],
  [77, 4],
  [69, 4],
  [70, 12, 19],
  [70, 1],
  [72, 3],
  [74, 1],
  [75, 3],
  [77, 1],
  [79, 3],
  [80, 1],
  // C 段：上冲冲下洗洗 左搓搓右揉揉 有空再来握握手！
  [82, 4],
  [82, 3],
  [82, 1],
  [82, 4],
  [81, 3],
  [79, 1],
  [81, 3],
  [81, 3],
  [81, 2],
  [81, 4],
  [79, 3],
  [77, 1],
  [79, 4, 7],
  [79, 1],
  [79, 4],
  [82, 4],
  [79, 4],
  [79, 4],
  [77, 4, 8],
  // 上冲冲下洗洗 左搓搓右揉揉 我家的浴缸好好坐！+ 转折过门
  [82, 4],
  [82, 3],
  [82, 1],
  [82, 4],
  [81, 3],
  [79, 1],
  [81, 3],
  [81, 3],
  [81, 2],
  [81, 4],
  [79, 3],
  [77, 1],
  [79, 3],
  [79, 3],
  [79, 2],
  [79, 4],
  [82, 4, 12],
  [82, 4],
  [81, 4],
  [82, 12, 19],
  [65, 1],
  [64, 3],
  [65, 1],
  [67, 3],
  [69, 1],
  [70, 3],
  [72, 1],
  // 尾声：结尾「噜啦啦」+ 切分收尾 Fine
  ...lulala,
  [69, 4],
  [67, 4],
  [65, 4],
  [69, 4],
  [70, 8, 16],
  [69, 4, 8],
  [67, 4, 8],
  [65, 4, 8],
  [69, 4, 8],
  [70, 12, 16],
]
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
      const [midi, hold] = melody[i]
      const hz = 440 * 2 ** ((midi - 69) / 12)
      const t = audio.currentTime
      const length = Math.min(0.56, Math.max(0.18, hold * STEP_S + 0.14))
      // Crisp droplet attack settling quickly onto a clear marimba/water-harp pitch.
      function tone(pitch: number, volume: number, duration: number, glide = false) {
        const osc = audio.createOscillator()
        const gain = audio.createGain()
        if (glide) {
          osc.frequency.setValueAtTime(pitch * 0.9, t)
          osc.frequency.exponentialRampToValueAtTime(pitch * 1.015, t + 0.006)
          osc.frequency.exponentialRampToValueAtTime(pitch, t + 0.016)
        } else {
          osc.frequency.setValueAtTime(pitch, t)
        }
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(volume, t + (glide ? 0.004 : 0.002))
        if (glide) gain.gain.exponentialRampToValueAtTime(volume * 0.36, t + duration * 0.35)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
        osc.connect(gain).connect(audio.destination)
        osc.start(t)
        osc.stop(t + duration + 0.01)
      }
      tone(hz, rich ? 0.088 : 0.062, length, true)
      tone(hz * 2, rich ? 0.024 : 0.016, Math.min(0.13, length * 0.45))
      tone(hz * 4, rich ? 0.016 : 0.011, 0.042)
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
      const [, hold, step = hold] = melody[i]
      playNote(i, true)
      onBeat(i / (melody.length - 1))
      i++
      next += step * STEP_MS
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
