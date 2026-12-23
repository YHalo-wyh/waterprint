<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mobileViewport } from './motion'

const props = defineProps<{ still: boolean; pulse: number }>()
const water = ref<HTMLCanvasElement>()
const photo = ref<HTMLImageElement>()
const ready = ref(false)
let frame = 0,
  elapsed = 0,
  previous = 0
const ripples = [-10, -10, -10, -10]
let paint: (() => void) | undefined
let cleanup: (() => void) | undefined

// Animate refraction in the existing render's UV coordinates. All waves travel
// outwards from the reflection rather than moving the horizon or the sky.
const shader = `
precision highp float;
uniform sampler2D surface;
uniform float seconds;
uniform vec4 pulses;
varying vec2 uv;
float ring(float radius, float age) {
  return sin(170.*radius-age*32.)*exp(-pow(abs(radius-.19*age)*24.,2.))*(1.-smoothstep(1.4,3.,age));
}
void main(){
  vec2 p=uv-vec2(.5,.435);
  p.y *= .27;
  float radius=length(p);
  float fade=smoothstep(0.,.23,uv.y);
  float ripple=sin(radius*136.-seconds*3.7)*exp(-4.*radius);
  float pulseWave=.58*ring(radius,mod(seconds,3.49));
  for(int i=0;i<4;i++){pulseWave+=ring(radius,pulses[i]);}
  pulseWave=clamp(pulseWave,-1.6,1.6);
  vec2 drift=vec2(sin(uv.y*51.+seconds*1.85)+sin(uv.x*78.+seconds),
                  cos(uv.y*70.+seconds*1.2+sin(uv.x*158.))+cos(uv.x*41.-seconds));
  vec2 slope=vec2(.0025,.009)*drift+vec2(.004,.018)*p/max(.001,radius)*(ripple+2.*pulseWave);
  vec3 color=texture2D(surface,clamp(uv+slope*fade,0.,1.)).rgb;
  color.b=max(color.b, color.r);
  color+=vec3(.06,.09,.12)*fade*max(0.,ripple+pulseWave);
  gl_FragColor=vec4(color,1.);
}`

function tick(time: number) {
  if (time - previous > 31) {
    elapsed += Math.min(50, time - previous) / 1000
    previous = time
    paint?.()
  }
  frame = requestAnimationFrame(tick)
}
function schedule() {
  cancelAnimationFrame(frame)
  if (paint && !props.still && !document.hidden) frame = requestAnimationFrame(tick)
}
function init() {
  const node = water.value,
    img = photo.value
  if (!node || !img?.naturalWidth || paint) return
  const gl = node.getContext('webgl', { alpha: false, antialias: false, depth: false })
  if (!gl) return
  const program = gl.createProgram()
  if (!program) return
  function compile(type: number, src: string) {
    const stage = gl!.createShader(type)!
    gl!.shaderSource(stage, src)
    gl!.compileShader(stage)
    gl!.attachShader(program!, stage)
    gl!.deleteShader(stage)
  }
  compile(
    gl.VERTEX_SHADER,
    'attribute vec2 pos; uniform float span; varying vec2 uv; void main(){uv=vec2(pos.x*span,-pos.y)*.5+.5;gl_Position=vec4(pos,0.,1.);}',
  )
  compile(gl.FRAGMENT_SHADER, shader)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const triangle = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const pos = gl.getAttribLocation(program, 'pos')
  gl.enableVertexAttribArray(pos)
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
  const seconds = gl.getUniformLocation(program, 'seconds')
  const pulse = gl.getUniformLocation(program, 'pulses')
  const span = gl.getUniformLocation(program, 'span')
  paint = () => {
    gl.uniform1f(seconds, elapsed)
    gl.uniform4fv(
      pulse,
      ripples.map((at) => Math.min(6, elapsed - at)),
    )
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const resize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect
    if (!width || !height) return
    const scale = mobileViewport.matches ? Math.min(devicePixelRatio, 2) : devicePixelRatio
    node.width = Math.min(2400, Math.round(width * scale))
    node.height = Math.min(700, Math.round(height * scale))
    // The mobile photo is 250% wide. Only shade its visible center on the narrower canvas.
    gl.uniform1f(span, width / (img.clientWidth || width))
    gl.viewport(0, 0, node.width, node.height)
    paint?.()
  })
  resize.observe(node)
  cleanup = () => {
    resize.disconnect()
    gl.deleteBuffer(triangle)
    gl.deleteTexture(texture)
    gl.deleteProgram(program)
    paint = undefined
  }
  gl.uniform1f(span, 1)
  paint()
  ready.value = true
  schedule()
}
function lost(event: Event) {
  event.preventDefault()
  cleanup?.()
  ready.value = false
  schedule()
}
watch(
  () => props.pulse,
  () => {
    ripples.shift()
    ripples.push(elapsed)
  },
)
watch(() => props.still, schedule)
onMounted(() => {
  document.addEventListener('visibilitychange', schedule)
  init()
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', schedule)
  cancelAnimationFrame(frame)
  cleanup?.()
})
</script>
<template>
  <img
    ref="photo"
    class="ocean"
    src="/art/surface.webp"
    alt=""
    :class="{ 'drifting-water': !ready && !still }"
    fetchpriority="high"
    @load="init"
  />
  <canvas
    ref="water"
    class="ocean"
    aria-hidden="true"
    :class="{ 'water-ready': ready }"
    @webglcontextlost="lost"
    @webglcontextrestored="init"
  ></canvas>
</template>
