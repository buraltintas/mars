// The hero in 3D: the sun, one lap of track for every year, and a little red race car
// parked where Mars is today. Tapping it sends the car round one more lap.
// app.js loads this after the page; if WebGL or the module fails it draws the flat SVG.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js'

const C = {
  ink: 0x14213d,
  track: 0x2353b8,
  red: 0xd62839,
  redDark: 0x7a1420,
  sun: 0xf4b400,
  mist: 0xc9d4e8,
  glass: 0x9fe3ee,
  steel: 0xd6dfee,
}

const easeOut = (t) => 1 - Math.pow(1 - t, 3)
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d'), size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const softDisc = (color, alpha) =>
  canvasTexture(128, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    grad.addColorStop(0, `rgba(${color},${alpha})`)
    grad.addColorStop(1, `rgba(${color},0)`)
    g.fillStyle = grad
    g.fillRect(0, 0, s, s)
  })

// The start line as a strip of asphalt with checkered edges and every lap's number
// painted on it, where that lap crosses. This year's number is in yellow paint.
function startStrip(width, length, laps, farEnd) {
  const PX = 460
  const canvas = document.createElement('canvas')
  const w = (canvas.width = Math.round(width * PX))
  const h = (canvas.height = Math.round(length * PX))
  const g = canvas.getContext('2d')
  g.fillStyle = '#2b3348'
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < (w * h) / 40; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)'
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2)
  }
  const sq = 22
  for (let y = 0, row = 0; y < h; y += sq, row++) {
    for (let col = 0; col < 2; col++) {
      g.fillStyle = (row + col) % 2 ? '#ffffff' : '#14213d'
      g.fillRect(col * sq, y, sq, sq)
      g.fillStyle = (row + col) % 2 ? '#14213d' : '#ffffff'
      g.fillRect(w - (2 - col) * sq, y, sq, sq)
    }
  }
  // Stretched along the track like real road markings, so they read upright from the
  // camera's low angle.
  const STRETCH = 1.45
  g.font = '800 190px "Baloo 2", ui-rounded, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.globalAlpha = 0.95
  const room = w - 4 * sq - 24
  laps.forEach(({ n, r, now }) => {
    const text = String(n)
    g.save()
    g.translate(w / 2, (farEnd - r) * PX + 16 * STRETCH)
    // Two-digit numbers are squeezed sideways to fit between the checkers.
    g.scale(Math.min(1, room / g.measureText(text).width), STRETCH)
    g.fillStyle = now ? '#f4b400' : '#f4f6fb'
    g.fillText(text, 0, 0)
    g.restore()
  })
  g.globalAlpha = 1
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

// A friendly race car built from simple shapes. It faces +x.
function makeCar() {
  const car = new THREE.Group()
  const body = new THREE.Group()
  car.add(body)

  const paint = new THREE.MeshStandardMaterial({ color: C.red, roughness: 0.35, metalness: 0.15 })
  const side = new THREE.Shape()
  side.moveTo(-0.33, 0.06)
  side.lineTo(-0.33, 0.17)
  side.quadraticCurveTo(-0.32, 0.21, -0.25, 0.21)
  side.lineTo(0.1, 0.2)
  side.quadraticCurveTo(0.3, 0.19, 0.35, 0.12)
  side.lineTo(0.35, 0.07)
  side.quadraticCurveTo(0.35, 0.05, 0.31, 0.05)
  side.lineTo(-0.3, 0.05)
  side.quadraticCurveTo(-0.33, 0.05, -0.33, 0.06)
  const hull = new THREE.ExtrudeGeometry(side, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 3, curveSegments: 10 })
  hull.translate(0, 0, -0.14)
  body.add(new THREE.Mesh(hull, paint))

  const cabinShape = new THREE.Shape()
  cabinShape.moveTo(-0.21, 0.2)
  cabinShape.lineTo(-0.15, 0.32)
  cabinShape.lineTo(0.03, 0.32)
  cabinShape.lineTo(0.14, 0.2)
  cabinShape.closePath()
  const cabin = new THREE.ExtrudeGeometry(cabinShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2 })
  cabin.translate(0, 0, -0.11)
  body.add(new THREE.Mesh(cabin, new THREE.MeshStandardMaterial({ color: C.glass, roughness: 0.08, metalness: 0.1 })))

  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.25), paint)
  roof.position.set(-0.058, 0.335, 0)
  body.add(roof)

  // Yellow lightning bolts on both sides.
  const bolt = new THREE.Shape()
  bolt.moveTo(-0.17, 0.1)
  bolt.lineTo(-0.03, 0.17)
  bolt.lineTo(-0.05, 0.135)
  bolt.lineTo(0.13, 0.165)
  bolt.lineTo(-0.01, 0.085)
  bolt.lineTo(0.01, 0.115)
  bolt.closePath()
  const boltMaterial = new THREE.MeshBasicMaterial({ color: C.sun, side: THREE.DoubleSide })
  const right = new THREE.Mesh(new THREE.ShapeGeometry(bolt), boltMaterial)
  right.position.z = 0.168
  const left = right.clone()
  left.position.z = -0.168
  body.add(right, left)

  const lamp = new THREE.MeshStandardMaterial({ color: C.sun, emissive: C.sun, emissiveIntensity: 0.6 })
  const tail = new THREE.MeshStandardMaterial({ color: C.redDark })
  for (const z of [-0.09, 0.09]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.07), lamp)
    head.position.set(0.365, 0.115, z)
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 0.07), tail)
    back.position.set(-0.355, 0.15, z)
    body.add(head, back)
  }

  const wheels = []
  const tyre = new THREE.MeshStandardMaterial({ color: C.ink, roughness: 0.8 })
  const rim = new THREE.MeshStandardMaterial({ color: C.steel, roughness: 0.4, metalness: 0.5 })
  for (const x of [-0.2, 0.2]) {
    for (const z of [-0.155, 0.155]) {
      const wheel = new THREE.Group()
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 20), tyre)
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.074, 12), rim)
      t.rotation.x = r.rotation.x = Math.PI / 2
      wheel.add(t, r)
      wheel.position.set(x, 0.08, z)
      car.add(wheel)
      wheels.push(wheel)
    }
  }

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.55),
    new THREE.MeshBasicMaterial({ map: softDisc('20,33,61', 0.45), transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.004
  car.add(shadow)

  return { car, body, wheels }
}

// Part of a lap, from one angle to another, measured clockwise from the start line.
class LapCurve extends THREE.Curve {
  constructor(radius, from, to, y) {
    super()
    Object.assign(this, { radius, from, to, y })
  }
  getPoint(t, target = new THREE.Vector3()) {
    const a = this.from + t * (this.to - this.from)
    return target.set(this.radius * Math.sin(a), this.y, -this.radius * Math.cos(a))
  }
}

export async function mountOrbit(host, { years, progress, reduceMotion, label }) {
  await document.fonts?.ready

  const canvas = document.createElement('canvas')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', label)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100)
  const world = new THREE.Group()
  scene.add(world)

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c4dd, 2.2))
  const key = new THREE.DirectionalLight(0xffffff, 2.2)
  key.position.set(3, 8, 6)
  scene.add(key)
  const warm = new THREE.PointLight(0xffc94a, 3, 0, 0)
  warm.position.set(0, 0.6, 0)
  scene.add(warm)

  // The sun: a warm ball, brighter in the middle, with a ring of turning rays.
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: { core: { value: new THREE.Color(0xffd84d) }, rim: { value: new THREE.Color(0xf08c00) } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 core;
        uniform vec3 rim;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float edge = pow(1.0 - max(dot(vNormal, vView), 0.0), 1.6);
          gl_FragColor = vec4(mix(core, rim, edge), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  )
  sun.position.y = 0.25
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDisc('255,196,40', 0.5), depthWrite: false }))
  glow.scale.setScalar(2.6)
  glow.position.copy(sun.position)
  world.add(glow, sun)

  // The rays always face the camera and turn slowly, long and short in turn.
  const rays = new THREE.Group()
  const spin = new THREE.Group()
  rays.add(spin)
  scene.add(rays)
  const ray = (length, color) => {
    const w = 0.085
    const shape = new THREE.Shape()
    shape.moveTo(-w, 0.57)
    shape.lineTo(-0.018, length - 0.02)
    shape.quadraticCurveTo(0, length + 0.012, 0.018, length - 0.02)
    shape.lineTo(w, 0.57)
    shape.closePath()
    return new THREE.Mesh(new THREE.ShapeGeometry(shape, 6), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }))
  }
  for (let i = 0; i < 12; i++) {
    const r = i % 2 ? ray(0.72, 0xffc21a) : ray(0.8, 0xf5a300)
    r.rotation.z = (i / 12) * Math.PI * 2
    spin.add(r)
  }
  const sunWorld = new THREE.Vector3()

  // One lap for every year, the last five at most, so there is room for the numbers.
  const total = years + 1
  const first = Math.max(1, total - 4)
  const shown = total - first + 1
  const inner = 1.5
  const outer = 3.45
  const radius = (k) => (shown === 1 ? outer : inner + ((k - first) * (outer - inner)) / (shown - 1))
  const R = radius(total)
  // Each lap stops at the edges of the start strip.
  const STRIP = 0.6
  const gap = (r) => STRIP / 2 / r
  for (let k = first; k <= years; k++) {
    const r = radius(k)
    const ring = new THREE.Mesh(
      new THREE.TubeGeometry(new LapCurve(r, gap(r), Math.PI * 2 - gap(r), 0), 200, 0.03, 8, false),
      new THREE.MeshStandardMaterial({ color: C.track, transparent: true, opacity: 0.35 + (0.55 * (k - first + 1)) / shown, roughness: 0.5 }),
    )
    world.add(ring)
  }

  // This year's lap: dots for the road ahead, a red line for the part already driven.
  const dotAngles = Array.from({ length: 96 }, (_, i) => (i / 96) * Math.PI * 2).filter((a) => a > gap(R) && a < Math.PI * 2 - gap(R))
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 8, 6), new THREE.MeshBasicMaterial({ color: C.mist }), dotAngles.length)
  const m = new THREE.Matrix4()
  dotAngles.forEach((a, i) => dots.setMatrixAt(i, m.makeTranslation(R * Math.sin(a), 0.02, -R * Math.cos(a))))
  world.add(dots)

  const SEGMENTS = 160
  const RADIAL = 8
  const arcGeometry = new THREE.TubeGeometry(new LapCurve(R, gap(R), Math.max(progress * Math.PI * 2, gap(R) + 0.001), 0.03), SEGMENTS, 0.055, RADIAL, false)
  const arc = new THREE.Mesh(arcGeometry, new THREE.MeshStandardMaterial({ color: C.red, roughness: 0.4 }))
  world.add(arc)
  const showArc = (f) => arcGeometry.setDrawRange(0, Math.floor(Math.max(0, Math.min(1, f)) * SEGMENTS) * RADIAL * 6)

  // The start line, where every birthday falls.
  // It reaches a little past the outer lap and stops short of the sun's rays.
  const stripLength = outer - inner + 0.5
  const laps = Array.from({ length: shown }, (_, i) => ({ n: first + i, r: radius(first + i), now: first + i === total }))
  const stripTexture = startStrip(STRIP, stripLength, laps, outer + 0.3)
  stripTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(STRIP, stripLength), new THREE.MeshBasicMaterial({ map: stripTexture }))
  strip.rotation.x = -Math.PI / 2
  strip.position.set(0, 0.006, -(outer + 0.3 - stripLength / 2))
  world.add(strip)

  const { car, body, wheels } = makeCar()
  car.scale.setScalar(1.25)
  world.add(car)

  // Puffs of smoke behind the car when it races.
  const puffMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
  const puffs = Array.from({ length: 14 }, () => {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), puffMaterial.clone())
    p.userData.life = 0
    world.add(p)
    return p
  })
  let nextPuff = 0

  const place = (angle) => {
    car.position.set(R * Math.sin(angle), 0, -R * Math.cos(angle))
    car.rotation.y = -angle
  }

  const today = progress * Math.PI * 2
  host.replaceChildren(canvas)

  const resize = () => {
    const w = host.clientWidth || 400
    const h = Math.round(w * 0.84)
    renderer.setSize(w, h, false)
    canvas.style.width = '100%'
    canvas.style.height = 'auto'
    canvas.style.aspectRatio = `${w} / ${h}`
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  new ResizeObserver(resize).observe(host)

  const camFrom = new THREE.Vector3(0, 14, 2.5)
  const camTo = new THREE.Vector3(0, 9.6, 6.9)
  const look = new THREE.Vector3(0, 0, 0.25)

  // Where the pointer is, for a gentle tilt of the whole scene.
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 }
  if (!reduceMotion) {
    window.addEventListener(
      'pointermove',
      (e) => {
        tilt.tx = (e.clientY / window.innerHeight - 0.5) * 0.12
        tilt.ty = (e.clientX / window.innerWidth - 0.5) * 0.14
      },
      { passive: true },
    )
  }

  const clock = new THREE.Clock()
  const INTRO = 2.4
  let lap = null
  let elapsed = reduceMotion ? INTRO : 0

  const lapOnce = () => {
    if (lap) return
    if (reduceMotion) return
    lap = { start: clock.elapsedTime, duration: 2.6 }
  }
  canvas.addEventListener('click', lapOnce)
  canvas.style.cursor = 'pointer'

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05)
    elapsed += dt
    const time = clock.elapsedTime

    // Opening: the camera settles while the car drives to today's spot.
    const intro = Math.min(1, elapsed / INTRO)
    const k = easeOut(intro)
    camera.position.lerpVectors(camFrom, camTo, reduceMotion ? 1 : k)
    camera.lookAt(look)
    let angle = today * k
    showArc(k)
    let speed = intro < 1 ? 1 - intro : 0

    if (lap) {
      const t = Math.min(1, (time - lap.start) / lap.duration)
      angle = today + easeInOut(t) * Math.PI * 2
      speed = Math.sin(Math.PI * t)
      if (t >= 1) lap = null
    }
    place(angle)

    for (const w of wheels) w.rotation.z -= speed * 0.5
    body.position.y = speed > 0.05 ? 0.006 * Math.sin(time * 40) : 0.004 * Math.sin(time * 7)
    body.rotation.z = speed * 0.04

    if (!reduceMotion && speed > 0.25 && Math.random() < speed * 0.6) {
      const p = puffs[nextPuff++ % puffs.length]
      const back = new THREE.Vector3(-0.38, 0.1, (Math.random() - 0.5) * 0.12).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.rotation.y)
      p.position.copy(car.position).add(back)
      p.userData.life = 1
    }
    for (const p of puffs) {
      if (p.userData.life <= 0) continue
      p.userData.life -= dt * 1.4
      const life = Math.max(0, p.userData.life)
      p.material.opacity = life * 0.7
      p.scale.setScalar(0.6 + (1 - life) * 1.6)
      p.position.y += dt * 0.25
    }

    if (!reduceMotion) {
      const pulse = 1 + 0.03 * Math.sin(time * 2)
      sun.scale.setScalar(pulse)
      glow.scale.setScalar(2.6 * (1 + 0.06 * Math.sin(time * 1.3)))
      spin.rotation.z = -time * 0.18
      spin.scale.setScalar(1 + 0.04 * Math.sin(time * 2.6))
      tilt.x += (tilt.tx - tilt.x) * 0.05
      tilt.y += (tilt.ty - tilt.y) * 0.05
      world.rotation.x = tilt.x
      world.rotation.y = tilt.y
    }
    world.updateMatrixWorld()
    rays.position.copy(sun.getWorldPosition(sunWorld))
    rays.quaternion.copy(camera.quaternion)

    renderer.render(scene, camera)
  }

  // Draw only while the hero is on screen.
  let running = false
  const run = (on) => {
    if (on === running) return
    running = on
    if (on) clock.getDelta()
    renderer.setAnimationLoop(on ? frame : null)
  }
  new IntersectionObserver(([entry]) => run(entry.isIntersecting && !document.hidden)).observe(host)
  document.addEventListener('visibilitychange', () => run(!document.hidden && host.getBoundingClientRect().bottom > 0))
  if (reduceMotion) frame()

  return { lap: lapOnce }
}
