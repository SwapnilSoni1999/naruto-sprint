import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, ShaderMaterial, Vector2, Vector3, VideoTexture } from 'three'
import type { Journey } from './playback'
import { chapters } from './story'

// The unrotated camera sees the entire film at depth 1. Dust lives between
// that plane and the lens, so nearby particles move farther during a pan.
const project = `
vec4 projectLayer(vec2 point, float depth) {
  vec2 scale = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  return projectionMatrix * viewMatrix * vec4(point * depth / scale, -depth, 1.);
}`
const vert = `
${project}
varying vec2 coord;
void main() {
  coord = uv;
  gl_Position = projectLayer(position.xy,1.);
}`
// Video samples already carry the display transfer function. Composite in display space.
const frag = `
varying vec2 coord;
uniform sampler2D outgoing, incoming;
uniform vec2 fit, pointer, focus;
uniform vec3 tint;
uniform float boost, wave, seconds, aspect;

float hash(float x) { return fract(sin(x*13.529)*43758.5); }
vec3 readFrame(vec2 uv, float gate) {
  return mix(texture2D(outgoing,uv).rgb,texture2D(incoming,uv).rgb,gate);
}
void main(){
  vec2 p = coord - .5;
  vec2 uv = p*fit + .5;
  vec3 color;
  if(boost <= .001) {
    color=texture2D(outgoing,uv).rgb;
  } else {
    vec2 dir = p - pointer*.018;
    float r = length(dir*vec2(aspect,1.));
    float keep = smoothstep(.09,.245,length((coord-focus)*vec2(1.,.44)));
    float edge = smoothstep(.08,.91,r)*mix(.12,1.,keep);
    float angle = atan(dir.y,dir.x);
    float ray = hash(floor(angle*135.));
    float front = wave*1.6 - .16 - r/max(1.,aspect*.72) + .016*sin(9.*angle+seconds*9.);
    float gate = smoothstep(-.047,.047,front);
    float shock = exp(-abs(front)*14.)*sin(wave*3.14159);
    uv -= dir*fit*(.025*boost + .062*shock);
    color = readFrame(uv,gate);
    for (int i=1;i<7;i++) {
      color += readFrame(uv-dir*fit*float(i)*.031*boost*edge,gate);
    }
    color/=7.;
    float rush = pow(max(0.,cos(r*4. - seconds*22. + ray*71.)),6.);
    float spark = smoothstep(.76,1.,ray) * rush;
    color += boost*edge*(spark*.75 + .09)*mix(tint,vec3(1.),.55);
    color += (shock*.83 + .26*pow(max(0.,sin(wave*3.14159)),4.))*mix(tint,vec3(1.),.55);
  }
  gl_FragColor=vec4(color,1.);
}`

const moteVert = `
${project}
uniform float seconds, boost, ratio, chapter;
varying float alpha, angle;
void main() {
  float f = fract(position.z+seconds*(.12+.12*position.y));
  vec2 p = (position.xy-.5)*2.9;
  p.x+=.09*sin(position.z*58.+seconds);
  angle=position.y*35.+seconds*1.72;
  if(chapter==1.) p.y-=.26*f;
  if(chapter==3.) p.y+=.26*f;
  p *= .35+f*f*1.34;
  alpha = sin(3.14159*f)*smoothstep(.12,.8,length(p))*.8;
  gl_PointSize = ratio*(2.+6.*f+boost*9.+(chapter==1.?5.:0.));
  gl_Position = projectLayer(p,mix(.91,.26,f));
}`
const moteFrag = `
uniform vec3 tint;
uniform float chapter;
varying float alpha, angle;
void main(){
  vec2 p = gl_PointCoord-.5;
  float strength = max(0.,1.-length(p)*2.);
  vec3 hue=tint;
  if(chapter==1.){
    p = mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p;
    p.y*=1.65+.6*sin(angle);
    strength = 1.-smoothstep(.15,.49,length(p));
    hue=vec3(1.,.57,.69);
  }
  if(chapter==3.) hue=vec3(1.,.57,.2);
  gl_FragColor = vec4(mix(hue,vec3(1.),strength*.65),strength*strength*alpha);
}`

function useCursorCamera(aim: CinemaProps['aim'], cursor: Vector2) {
  const target = useMemo(() => new Vector2(), [])
  const corner = useMemo(() => new Vector3(), [])
  useFrame(({ camera }, dt) => {
    target.set(aim.x, aim.y)
    cursor.lerp(target, 1 - Math.exp(-11 * dt))
    if (cursor.distanceToSquared(target) < 1e-7) cursor.copy(target)
    const w = 1 / camera.projectionMatrix.elements[0]
    const h = 1 / camera.projectionMatrix.elements[5]
    const x = cursor.x * w
    const y = cursor.y * h
    camera.rotation.set(0.033 * y, (-0.04 * x) / (1 + w * w), 0, 'YXZ')
    camera.position.set(0.075 * x, 0.048 * y, 0)

    // Fit the four rotated corner rays to the film. Move forward only as
    // much as necessary to cover the viewport, with zero crop at rest.
    let distance = 1
    for (let i = 0; i < 4; i++) {
      const sx = i & 1 ? 1 : -1
      const sy = i & 2 ? 1 : -1
      corner.set(sx * w, sy * h, -1).applyQuaternion(camera.quaternion)
      distance = Math.min(
        distance,
        ((sx * w - camera.position.x) * -corner.z) / corner.x,
        ((sy * h - camera.position.y) * -corner.z) / corner.y,
      )
    }
    camera.position.z = distance - 1
  })
}

type CinemaProps = { aim: { x: number; y: number }; engine: Journey; lost: () => void }

function Composite({ engine, aim, lost }: CinemaProps) {
  const { gl, size, setDpr } = useThree()
  // Fiber releases the old WebGL context on unmount during an aspect change.
  // Only a loss on the current canvas should trigger native video fallback.
  useEffect(() => {
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextlost', lost)
    return () => canvas.removeEventListener('webglcontextlost', lost)
  }, [gl, lost])
  const stats = useRef({ slow: 0, frames: 0 })
  const resources = useMemo(() => {
    const textures = engine.players.map((p) => {
      const texture = new VideoTexture(p)
      // The opening frame may already be paused for the loader's handoff.
      if (p.readyState >= 2) texture.needsUpdate = true
      return texture
    })
    const seeds = Float32Array.from({ length: 180 * 3 }, () => Math.random())
    const uniforms = {
      outgoing: { value: textures[0] },
      incoming: { value: textures[0] },
      seconds: { value: 0 },
      boost: { value: 0 },
      wave: { value: 0 },
      ratio: { value: 1 },
      chapter: { value: 0 },
      aspect: { value: 1 },
      fit: { value: new Vector2(1, 1) },
      pointer: { value: new Vector2() },
      focus: { value: new Vector2() },
      tint: { value: new Color() },
    }
    // Both passes must read the same live uniform objects. JSX's uniforms
    // property is shallow-copied by Fiber, so construct the materials here.
    const film = new ShaderMaterial({
      uniforms,
      vertexShader: vert,
      fragmentShader: frag,
      depthWrite: false,
    })
    const motes = new ShaderMaterial({
      uniforms,
      vertexShader: moteVert,
      fragmentShader: moteFrag,
      depthWrite: false,
      transparent: true,
    })
    return { textures, seeds, uniforms, film, motes }
  }, [engine])
  const { textures, seeds, uniforms: u } = resources
  useCursorCamera(aim, u.pointer.value)
  useEffect(
    () => () => {
      textures.forEach((t) => t.dispose())
      resources.motes.dispose()
      resources.film.dispose()
    },
    [resources, textures],
  )
  useFrame((_, dt) => {
    const active = engine.active
    if (!engine.view.ready || active.readyState < 2) return
    const aspect = size.width / size.height
    const videoAspect = active.videoWidth / active.videoHeight
    const wave = engine.wave
    const mixing = wave > 0 && wave < 1 && engine.spare.readyState >= 2
    const beforeSwap = engine.view.pending !== null
    u.outgoing.value = textures[mixing && !beforeSwap ? 1 - engine.front : engine.front]
    u.incoming.value = textures[mixing && beforeSwap ? 1 - engine.front : engine.front]
    u.seconds.value = engine.elapsed
    u.chapter.value = engine.view.chapter
    u.boost.value = engine.energy
    u.wave.value = wave
    u.ratio.value = gl.getPixelRatio()
    u.aspect.value = aspect
    u.fit.value.set(Math.min(1, aspect / videoAspect), Math.min(1, videoAspect / aspect))
    u.focus.value.set(
      videoAspect < 1 ? 0.5 : engine.view.chapter % 2 ? 0.35 : 0.63,
      videoAspect < 1 ? 0.62 : 0.5,
    )
    u.tint.value
      .set(chapters[engine.energy ? engine.tint : engine.view.chapter].color)
      .convertLinearToSRGB()
    if (!engine.stopped) {
      const s = stats.current
      if (dt > 0.036) s.slow++
      if (++s.frames === 100) {
        if (s.slow > 30 && gl.getPixelRatio() > 0.8) setDpr(Math.max(0.8, gl.getPixelRatio() * 0.8))
        s.frames = s.slow = 0
      }
    }
  })
  return (
    <>
      <mesh
        frustumCulled={false}
        material={resources.film}
        onAfterRender={() => {
          engine.presented = true
        }}
      >
        <planeGeometry args={[2, 2]} />
      </mesh>
      <points frustumCulled={false} material={resources.motes}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[seeds, 3]} />
        </bufferGeometry>
      </points>
    </>
  )
}

export default function Cinema({ engine, aim, lost }: CinemaProps) {
  return (
    <Canvas
      camera={{ position: [0, 0, 0], fov: 48, near: 0.05, far: 4 }}
      dpr={[1, 1.5]}
      gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
    >
      <Composite aim={aim} engine={engine} lost={lost} />
    </Canvas>
  )
}
