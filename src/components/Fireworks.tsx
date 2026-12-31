import { useEffect, useRef } from 'react'

const COLORS = ['#ffd166', '#ff5d8f', '#7bdff2', '#b8f26b', '#c59bff', '#ff9f5a']
type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; c: number }
type Rocket = { x: number; y: number; z: number; top: number; c: number }

/** Fireworks as glowing particles in 3D space, projected onto a canvas. `still` draws one quiet frame. */
export default function Fireworks({ still }: { still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!, ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(devicePixelRatio || 1, 1.5)
    let w = 0, h = 0
    const resize = () => { w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0) }
    resize()
    // one soft glow per colour, drawn once and reused (cheap on low-end phones)
    const glow = COLORS.map((color) => {
      const g = document.createElement('canvas'); g.width = g.height = 32
      const c = g.getContext('2d')!, r = c.createRadialGradient(16, 16, 0, 16, 16, 16)
      r.addColorStop(0, '#fff'); r.addColorStop(0.18, color); r.addColorStop(0.45, color + '55'); r.addColorStop(1, color + '00')
      c.fillStyle = r; c.fillRect(0, 0, 32, 32)
      return g
    })
    let sparks: Spark[] = [], rockets: Rocket[] = []
    const FOCAL = 520, pick = () => Math.floor(Math.random() * COLORS.length)
    const burst = (x: number, y: number, z: number, c: number) => {
      const n = 90, speed = 150 + Math.random() * 90, other = Math.random() < 0.4 ? pick() : c
      for (let i = 0; i < n; i++) {
        // evenly spread directions on a sphere
        const dy = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - dy * dy), a = i * 2.39996, s = speed * (i % 5 === 0 ? 0.55 : 1)
        sparks.push({ x, y, z, vx: Math.cos(a) * r * s, vy: dy * s, vz: Math.sin(a) * r * s, age: 0, life: 1.4 + Math.random() * 0.8, c: i % 3 ? c : other })
      }
    }
    const draw = (x: number, y: number, z: number, c: number, size: number, alpha: number, turn: number) => {
      const rx = x * Math.cos(turn) - z * Math.sin(turn), rz = x * Math.sin(turn) + z * Math.cos(turn)
      const k = FOCAL / (FOCAL + rz)
      if (k <= 0) return
      const d = size * k
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha * (0.45 + k * 0.55)))
      ctx.drawImage(glow[c], w / 2 + rx * k - d / 2, h * 0.36 + y * k - d / 2, d, d)
    }
    if (still) {
      for (const [x, y] of [[-110, -90], [105, -20], [-20, -170]]) burst(x, y, 0, pick())
      ctx.globalCompositeOperation = 'lighter'
      for (const p of sparks) draw(p.x + p.vx * 0.55, p.y + p.vy * 0.55, p.vz * 0.55, p.c, 11, 0.9, 0.3)
      return
    }
    let frame = 0, last = performance.now(), next = 0, time = 0
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now; time += dt; next -= dt
      if (next <= 0 && sparks.length < 520) {
        rockets.push({ x: (Math.random() - 0.5) * w * 0.8, y: h * 0.64, z: (Math.random() - 0.5) * 260, top: -h * (0.04 + Math.random() * 0.24), c: pick() })
        next = 0.45 + Math.random() * 0.55
      }
      // fade what is already there to leave trails, keeping the canvas see-through
      ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1
      ctx.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 11)})`; ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      const turn = Math.sin(time * 0.35) * 0.5
      rockets = rockets.filter((r) => {
        r.y -= h * 0.9 * dt
        draw(r.x, r.y, r.z, r.c, 13, 1, turn)
        if (r.y > r.top) return true
        burst(r.x, r.y, r.z, r.c)
        return false
      })
      sparks = sparks.filter((p) => {
        p.age += dt
        if (p.age > p.life) return false
        const drag = Math.pow(0.22, dt)
        p.vx *= drag; p.vz *= drag; p.vy = p.vy * drag + 70 * dt
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
        const left = 1 - p.age / p.life
        draw(p.x, p.y, p.z, p.c, 7 + left * 9, left * (left < 0.35 && Math.random() < 0.3 ? 0.2 : 1.2), turn)
        return true
      })
      frame = requestAnimationFrame(loop)
    }
    burst(0, -h * 0.18, 0, 0)
    frame = requestAnimationFrame(loop)
    addEventListener('resize', resize)
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', resize) }
  }, [still])
  return <canvas ref={ref} className="fireworks" aria-hidden="true" />
}
