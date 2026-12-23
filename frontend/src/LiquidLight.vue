<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { mobileViewport } from './motion'
const props = defineProps<{ still: boolean; chapter: string }>()
const canvas = ref<HTMLCanvasElement>()
const fragment = `
precision highp float;
uniform vec2 resolution;
uniform float clock, gain, lens;
uniform vec3 white, ice, blue, marine, pearl;
varying vec2 uv;
vec3 field(vec2 p) {
  float t = clock*.21;
  p += .21*vec2(sin(p.y*4.2+t)+.4*cos(p.x*3.2-t),cos(p.x*4.-t*.7));
  float a = p.y + .24*sin(5.*p.x-t) + .19*cos(3.1*p.y+3.*p.x+t*.65);
  float b = p.x + .17*cos(3.*a + t*.77);
  float f = .5+.5*sin(4.8*a - 2.*b + .9*sin(4.*b + t*.8));
  vec3 col = mix(white,ice,f);
  col = mix(col,marine,.59*smoothstep(.3,.94,f));
  col = mix(col,blue,.78*smoothstep(.81,1.,f));
  col = mix(col,pearl,.57*exp(-pow(abs(f-.55)*6.2,2.)));
  col += .16*exp(-pow(abs(f-.35)*13.,2.));
  return col;
}
void main() {
  float aspect=resolution.x/resolution.y;
  float portrait=1.-smoothstep(.75,1.06,aspect);
  vec2 p=uv*vec2(aspect,1.);
  vec2 center=vec2(mix(.89,.95,portrait)*aspect,.19+.07*portrait);
  center+=vec2(.055*sin(clock*.21),.033*cos(clock*.17));
  float radius=mix(.565,.39,portrait);
  vec2 v=(p-center)/radius;
  float dist=length(v);
  vec3 light=field(p);
  float edge=1.-smoothstep(.998,1.003,dist);
  if(edge*lens>.001) {
    float z=sqrt(max(0.,1.-dot(v,v)));
    vec2 q=center+v*radius*(.67+.3*z)+.18*vec2(z-.2,z);
    vec3 refraction=field(q+vec2(.12,-.01));
    refraction=mix(refraction,white,.33*pow(1.-z,1.5));
    refraction+=.28*exp(-pow(abs(dist-.996)*155.,2.));
    refraction=mix(refraction,blue,.37*exp(-pow(abs(dist-.976)*65.,2.)));
    light=mix(light,refraction,edge*lens);
  }
  float strength=mix(smoothstep(.24,.97,uv.x),.45+uv.y*.5,portrait);
  strength *= .57+.43*smoothstep(0.,.37,uv.y);
  strength *= 1.-.82*smoothstep(.63,1.,uv.y);
  float halo=exp(-dot((uv-vec2(mix(.70,.5,portrait),.46))*vec2(aspect,1.),(uv-vec2(mix(.70,.5,portrait),.46))*vec2(aspect,1.))*13.);
  vec3 base=mix(white,ice,.11+.23*uv.y);
  vec3 result=mix(base,light,gain*(.15+.85*strength)*(1.-.64*halo));
  float noise=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  gl_FragColor=vec4(result+(noise-.5)*.013,1.);
}`
let frame = 0
let last = 0
let time = 0
let paint: ((resize?: boolean) => void) | undefined
let dispose: (() => void) | undefined
let strength = 1
let lens = 1
const target = () =>
  props.chapter === 'hero'
    ? 1
    : props.chapter === 'season'
      ? 0.61
      : props.chapter === 'time'
        ? 0.55
        : props.chapter === 'personality'
          ? 0.44
          : 0.16
function draw(now: number) {
  if (document.hidden) return
  if (now - last > (mobileViewport.matches ? 60 : 40)) {
    const dt = Math.min(100, now - last)
    time += dt / 1000
    last = now
    strength += (target() - strength) * (1 - 0.9 ** (dt / 50))
    lens += ((props.chapter === 'hero' ? 1 : 0) - lens) * (1 - 0.88 ** (dt / 50))
    paint?.()
  }
  frame = requestAnimationFrame(draw)
}
function refresh() {
  cancelAnimationFrame(frame)
  if (!paint || document.hidden) return
  if (props.still) {
    strength = target()
    lens = props.chapter === 'hero' ? 1 : 0
  }
  paint(true)
  if (!props.still) frame = requestAnimationFrame(draw)
}
function prepare() {
  const el = canvas.value!
  const gl = el.getContext('webgl', { antialias: false, alpha: false, depth: false })
  if (!gl) return
  const program = gl.createProgram()
  if (!program) return
  function attach(type: number, source: string) {
    const stage = gl!.createShader(type)!
    gl!.shaderSource(stage, source)
    gl!.compileShader(stage)
    gl!.attachShader(program!, stage)
    gl!.deleteShader(stage)
  }
  attach(
    gl.VERTEX_SHADER,
    'attribute vec2 pos;varying vec2 uv;void main(){uv=vec2(pos.x,-pos.y)*.5+.5;gl_Position=vec4(pos,0.,1.);}',
  )
  attach(gl.FRAGMENT_SHADER, fragment)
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
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const clock = uniform('clock'),
    res = uniform('resolution'),
    power = uniform('gain'),
    ball = uniform('lens')
  const style = getComputedStyle(el)
  for (const name of ['white', 'ice', 'blue', 'marine', 'pearl']) {
    const hex = style
      .getPropertyValue('--' + name)
      .trim()
      .slice(1)
    gl.uniform3fv(
      uniform(name),
      [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    )
  }
  paint = (resize) => {
    if (resize) {
      const scale = mobileViewport.matches
        ? Math.min(0.85, 840 / innerWidth, 760 / innerHeight)
        : Math.min(devicePixelRatio, 1280 / innerWidth, 960 / innerHeight)
      const w = Math.max(1, Math.floor(innerWidth * scale)),
        h = Math.max(1, Math.floor(innerHeight * scale))
      if (el.width !== w) el.width = w
      if (el.height !== h) el.height = h
      gl.viewport(0, 0, w, h)
      gl.uniform2f(res, w, h)
    }
    gl.uniform1f(clock, time)
    gl.uniform1f(power, strength)
    gl.uniform1f(ball, lens)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  dispose = () => {
    gl.deleteBuffer(triangle)
    gl.deleteProgram(program)
  }
  refresh()
}
function lost(event: Event) {
  event.preventDefault()
  cancelAnimationFrame(frame)
  paint = undefined
}
watch(() => [props.still, props.chapter], refresh)
onMounted(() => {
  prepare()
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('resize', refresh)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  dispose?.()
  document.removeEventListener('visibilitychange', refresh)
  window.removeEventListener('resize', refresh)
})
</script>
<template>
  <canvas
    class="liquid-field"
    ref="canvas"
    aria-hidden="true"
    @webglcontextlost="lost"
    @webglcontextrestored="prepare"
  ></canvas>
</template>
