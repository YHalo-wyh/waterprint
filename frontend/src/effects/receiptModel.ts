// A curved, two-sided print. The front and back canvases remain available as a CSS 3D fallback.
const vertex = `#version 300 es
in vec2 uv;
uniform vec2 angles;
uniform float bend;
out vec2 printUV;
out vec3 normal;
vec3 rotateSheet(vec3 v, vec2 s, vec2 c) {
  vec3 r = vec3(v.x*c.y+v.z*s.y,v.y,v.z*c.y-v.x*s.y);
  return vec3(r.x, r.y*c.x-r.z*s.x, r.y*s.x+r.z*c.x);
}
void main() {
  vec2 s = sin(angles), c = cos(angles);
  vec2 p = (uv - .5) * vec2(1.5, -2.);
  // A shallow bow across the sheet, a hint of curl at each torn edge, and flex while turning.
  float z = .042*p.x*p.x + .017*sin(5.1*p.y + 1.7*p.x)
            + .065*pow(abs(p.y), 8.)*(.8+p.x) + bend*(.65-p.x*p.x-.35*p.y*p.y);
  // Use the surface derivatives at each vertex for a smooth highlight across mesh edges.
  float slope = .017*cos(5.1*p.y + 1.7*p.x);
  float dx = .084*p.x + 1.7*slope + .065*pow(abs(p.y),8.) - 2.*bend*p.x;
  float dy = 5.1*slope + .52*sign(p.y)*pow(abs(p.y),7.)*(.8+p.x) - .7*bend*p.y;
  normal = rotateSheet(vec3(-dx,-dy,1.),s,c);
  vec3 world = rotateSheet(vec3(p,z),s,c);
  printUV = c.x < 0. ? 1.-uv : uv;
  gl_Position = vec4(world.x/.75, world.y, -world.z*.48, 1.-world.z*.15);
}`
const fragment = `#version 300 es
precision highp float;
in vec2 printUV;
in vec3 normal;
uniform sampler2D front;
uniform sampler2D back;
out vec4 color;
void main() {
  vec2 uv = printUV;
  if (!gl_FrontFacing) uv.x = 1.-uv.x;
  vec4 printColor = gl_FrontFacing ? texture(front,uv) : texture(back,uv);
  if (printColor.a < .01) discard;
  vec3 n = normalize(gl_FrontFacing ? normal : -normal);
  vec3 l = normalize(vec3(-.4,.55,1.));
  float light = .82 + .22*max(dot(n,l),0.);
  float sheen = .095*pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),36.);
  color = vec4(printColor.rgb*light + vec3(.77,.92,1.)*sheen,printColor.a);
}`

export function createReceiptModel(
  canvas: HTMLCanvasElement,
  front: HTMLCanvasElement,
  back: HTMLCanvasElement,
) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
    // The sheet is drawn on demand, including when it moves into the enlarged view.
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  })
  if (!gl || gl.isContextLost()) return
  gl.viewport(0, 0, canvas.width, canvas.height)
  const program = gl.createProgram()
  if (!program) return
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) {
      gl.deleteProgram(program)
      return
    }
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const points: number[] = []
  const columns = 24,
    rows = 40
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const a = x / columns,
        b = (x + 1) / columns,
        c = y / rows,
        d = (y + 1) / rows
      points.push(a, c, a, d, b, c, b, c, a, d, b, d)
    }
  }
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW)
  const uv = gl.getAttribLocation(program, 'uv')
  gl.enableVertexAttribArray(uv)
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0)
  const textures = [front, back].map((face, i) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.uniform1i(gl.getUniformLocation(program, i ? 'back' : 'front'), i)
    return texture
  })
  const angles = gl.getUniformLocation(program, 'angles')
  const bend = gl.getUniformLocation(program, 'bend')
  gl.enable(gl.DEPTH_TEST)
  const dispose = () => {
    textures.forEach((texture) => gl.deleteTexture(texture))
    gl.deleteBuffer(buffer)
    gl.deleteProgram(program)
  }
  if (!buffer || textures.some((texture) => !texture) || gl.getError() !== gl.NO_ERROR) {
    dispose()
    return
  }
  return {
    draw(x: number, y: number, curl: number) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform2f(angles, x, y)
      gl.uniform1f(bend, curl)
      gl.drawArrays(gl.TRIANGLES, 0, points.length / 2)
    },
    dispose,
  }
}
