import { useEffect, useMemo, useRef } from 'react'

/**
 * Interactive version of the calendar's "interconnected nodes" artwork.
 * Positions come straight from the layered SVGs. Ambient motion:
 *  - nodes burst out of the hub when a month opens, edges draw in after them
 *  - nodes drift gently; light pulses travel the network edge to edge
 * Mouse / touch:
 *  - the cursor pushes nearby nodes aside (the mesh is elastic: every edge is a spring)
 *  - drag any node and fling it; its neighbours get pulled along, then everything springs back
 *  - click a node (or the hub) to fire a burst of pulses through its connections
 *  - click empty space to send a shockwave through the mesh
 *  - hovering a node lights up its connections
 * All per-frame work writes DOM attributes directly (no React re-renders).
 */

// Small deterministic PRNG so motion is stable between renders
const rng = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}

const near = (a, b) => Math.abs(a[0] - b[0]) < 0.06 && Math.abs(a[1] - b[1]) < 0.06

function buildGraph(data) {
  const hub = data.hub ?? [40, 74, 6]
  // node 0 = hub
  const nodes = [{ x: hub[0], y: hub[1], color: '#F7931E', hub: true }]
  for (const [x, y, color] of data.nodes) nodes.push({ x, y, color })

  const find = (x, y) => {
    let i = nodes.findIndex((n) => near([n.x, n.y], [x, y]))
    if (i === -1) {
      nodes.push({ x, y, color: '#3E6FD8', hidden: true })
      i = nodes.length - 1
    }
    return i
  }

  const seen = new Set()
  const edges = []
  for (const [x1, y1, x2, y2, op] of data.edges) {
    const a = find(x1, y1)
    const b = find(x2, y2)
    const key = a < b ? `${a}-${b}` : `${b}-${a}`
    if (a === b || seen.has(key)) continue
    seen.add(key)
    edges.push({ a, b, op })
  }

  const rand = rng(nodes.length * 7919 + edges.length)
  nodes.forEach((n, i) => {
    const dx = n.x - hub[0]
    const dy = n.y - hub[1]
    n.dist = Math.hypot(dx, dy)
    n.phase = rand() * Math.PI * 2
    n.freq = 0.35 + rand() * 0.45
    n.amp = n.hub ? 0 : 0.5 + rand() * 0.9
    n.delay = n.hub ? 0 : 0.15 + n.dist * 0.018 + rand() * 0.25
    n.idx = i
  })
  edges.forEach((e) => {
    e.delay = Math.max(nodes[e.a].delay, nodes[e.b].delay) + 0.25
  })

  // Bounds centred on the hub so the ring always sits in the middle
  let hw = hub[2] + 2
  let hh = hub[2] + 2
  for (const n of nodes) {
    hw = Math.max(hw, Math.abs(n.x - hub[0]) + 4)
    hh = Math.max(hh, Math.abs(n.y - hub[1]) + 4)
  }
  return { nodes, edges, hub, hw, hh }
}

const easeOutBack = (t) => {
  const c1 = 1.4
  const c3 = c1 + 1
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2
}
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t)


// Physics tuning (SVG user units / seconds)
const K_HOME = 26 // spring pulling each node back to its home position
const K_EDGE = 14 // spring along every edge (keeps the mesh elastic)
const DAMP = 5.5 // velocity damping per second
const PUSH_R = 9 // cursor repulsion radius
const PUSH_F = 260 // cursor repulsion strength
const MAX_OFF = 22 // max distance a node can be pulled from home
const PICK_R = 2.6 // how close the pointer must be to grab a node
const BURST = 28 // burst-pulse pool size

export default function Network({ data, square = false, minHalf = 0, className = '', label }) {
  const graph = useMemo(() => buildGraph(data), [data])
  const svgRef = useRef(null)
  const ix = useRef({ px: 0, py: 0, inside: false, hover: -1, drag: -1, downAt: 0, moved: 0, events: [] })

  const { nodes, edges, hub } = graph
  let { hw, hh } = graph
  hw = Math.max(hw, minHalf)
  hh = Math.max(hh, minHalf * 0.6)
  if (square) hw = hh = Math.max(hw, hh)
  const viewBox = `${hub[0] - hw} ${hub[1] - hh} ${hw * 2} ${hh * 2}`
  const pulseCount = edges.length ? Math.min(28, 3 + Math.round(edges.length / 18)) : 0

  // ---------- pointer handling (only records input; the frame loop does the physics) ----------
  const toSvg = (e) => {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!ctm) return null
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    return pt.matrixTransform(ctm.inverse())
  }
  const onPointerMove = (e) => {
    const p = toSvg(e)
    if (!p) return
    const s = ix.current
    s.moved += Math.hypot(p.x - s.px, p.y - s.py)
    s.px = p.x
    s.py = p.y
    s.inside = true
  }
  const onPointerDown = (e) => {
    const p = toSvg(e)
    if (!p) return
    const s = ix.current
    s.px = p.x
    s.py = p.y
    s.inside = true
    s.moved = 0
    s.downAt = performance.now()
    s.events.push({ type: 'down', x: p.x, y: p.y })
    svgRef.current.setPointerCapture?.(e.pointerId)
  }
  const onPointerUp = (e) => {
    const s = ix.current
    s.events.push({ type: 'up', click: s.moved < 1.2 && performance.now() - s.downAt < 400 })
    svgRef.current.releasePointerCapture?.(e.pointerId)
    if (e.pointerType !== 'mouse') s.inside = false
  }
  const onPointerLeave = () => {
    if (ix.current.drag < 0) ix.current.inside = false
  }

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const nodeEls = [...svg.querySelectorAll('[data-node]')]
    const glowEls = [...svg.querySelectorAll('[data-glow]')]
    const edgeEls = [...svg.querySelectorAll('[data-edge]')]
    const pulseEls = [...svg.querySelectorAll('[data-pulse]')]
    const burstEls = [...svg.querySelectorAll('[data-burst]')]
    const ringEl = svg.querySelector('[data-ring]')
    const s = ix.current
    s.events = []
    s.drag = -1
    s.hover = -1

    const rand = rng(edges.length + 17)
    const N = nodes.length
    const adj = nodes.map(() => [])
    edges.forEach((e, i) => {
      adj[e.a].push(i)
      adj[e.b].push(i)
      e.rest = Math.hypot(nodes[e.a].x - nodes[e.b].x, nodes[e.a].y - nodes[e.b].y)
    })

    const pulses = pulseEls.map(() => ({
      e: Math.floor(rand() * edges.length), p: -rand() * 1.5, dir: rand() < 0.5 ? 1 : -1, speed: 0.35 + rand() * 0.5,
    }))
    const bursts = burstEls.map(() => ({ e: 0, p: 0, dir: 1, gen: 0, live: false, color: '#fff' }))
    let ring = null

    // physics state
    const ox = new Float32Array(N), oy = new Float32Array(N) // offset from home
    const vx = new Float32Array(N), vy = new Float32Array(N)
    const fx = new Float32Array(N), fy = new Float32Array(N)
    const hx = new Float32Array(N), hy = new Float32Array(N) // home (entry anim + wobble)
    const px = new Float32Array(N), py = new Float32Array(N) // final positions
    const scale = new Float32Array(N)

    const nearestNode = (x, y, r) => {
      let best = -1
      let bd = r
      for (let i = 0; i < N; i++) {
        if (nodes[i].hidden || scale[i] < 0.5) continue
        const d = Math.hypot(px[i] - x, py[i] - y) - (nodes[i].hub ? hub[2] : 0)
        if (d < bd) {
          bd = d
          best = i
        }
      }
      return best
    }

    const fireBurst = (from, gen = 2) => {
      const list = adj[from]
      let k = 0
      for (const b of bursts) {
        if (b.live) continue
        if (k >= list.length) break
        const e = edges[list[k++]]
        Object.assign(b, { e: list[k - 1], p: 0, dir: e.a === from ? 1 : -1, gen, live: true, speed: 1.1 + rand() * 0.6,
          color: nodes[from].hub ? '#FFC46B' : nodes[from].color })
      }
    }
    const shockwave = (x, y, strength = 70) => {
      ring = { x, y, t: 0 }
      for (let i = 0; i < N; i++) {
        if (nodes[i].hub) continue
        const dx = px[i] - x
        const dy = py[i] - y
        const d = Math.hypot(dx, dy) || 0.001
        const k = Math.max(0, 1 - d / 30)
        vx[i] += (dx / d) * strength * k
        vy[i] += (dy / d) * strength * k
      }
    }

    let start = null
    let last = 0
    let raf

    const frame = (now) => {
      if (start === null) start = now
      const t = (now - start) / 1000
      const dt = Math.min(0.033, (now - last) / 1000 || 0.016)
      last = now

      // ---- input events ----
      for (const ev of s.events) {
        if (ev.type === 'down') {
          const n = nearestNode(ev.x, ev.y, PICK_R)
          if (n > 0) s.drag = n
          else if (n === 0) fireBurst(0, 3)
          else shockwave(ev.x, ev.y)
        } else if (ev.type === 'up') {
          if (s.drag > 0 && ev.click) fireBurst(s.drag)
          s.drag = -1
        }
      }
      s.events.length = 0
      if (s.drag < 0) s.hover = s.inside ? nearestNode(s.px, s.py, PICK_R) : -1
      else s.hover = s.drag
      svg.style.cursor = s.drag > 0 ? 'grabbing' : s.hover > 0 ? 'grab' : s.hover === 0 ? 'pointer' : 'crosshair'
      const hover = s.hover

      // ---- home positions (entry animation + gentle wobble) ----
      for (let i = 0; i < N; i++) {
        const n = nodes[i]
        const k = reduce ? 1 : clamp01((t - n.delay) / 0.7)
        const sc = k === 0 ? 0 : reduce ? 1 : easeOutBack(k)
        scale[i] = sc
        const wob = reduce ? 0 : n.amp
        const bx = n.x + Math.sin(t * n.freq + n.phase) * wob
        const by = n.y + Math.cos(t * n.freq * 0.8 + n.phase * 1.3) * wob
        hx[i] = hub[0] + (bx - hub[0]) * sc
        hy[i] = hub[1] + (by - hub[1]) * sc
        px[i] = hx[i] + ox[i]
        py[i] = hy[i] + oy[i]
        fx[i] = -K_HOME * ox[i]
        fy[i] = -K_HOME * oy[i]
      }

      // ---- edge springs ----
      for (const e of edges) {
        const dx = px[e.b] - px[e.a]
        const dy = py[e.b] - py[e.a]
        const d = Math.hypot(dx, dy) || 0.001
        const rest = e.rest * Math.min(scale[e.a], scale[e.b])
        const f = (K_EDGE * (d - rest)) / d
        fx[e.a] += dx * f
        fy[e.a] += dy * f
        fx[e.b] -= dx * f
        fy[e.b] -= dy * f
      }

      // ---- cursor repulsion ----
      if (s.inside && s.drag < 0) {
        for (let i = 1; i < N; i++) {
          const dx = px[i] - s.px
          const dy = py[i] - s.py
          const d = Math.hypot(dx, dy) || 0.001
          if (d < PUSH_R) {
            const k = (1 - d / PUSH_R) ** 2 * PUSH_F
            fx[i] += (dx / d) * k
            fy[i] += (dy / d) * k
          }
        }
      }

      // ---- integrate ----
      const damp = Math.exp(-DAMP * dt)
      for (let i = 1; i < N; i++) {
        if (i === s.drag) {
          const tx = s.px - hx[i]
          const ty = s.py - hy[i]
          vx[i] = (tx - ox[i]) / dt // remember velocity for the fling
          vy[i] = (ty - oy[i]) / dt
          ox[i] = tx
          oy[i] = ty
        } else {
          vx[i] = (vx[i] + fx[i] * dt) * damp
          vy[i] = (vy[i] + fy[i] * dt) * damp
          ox[i] += vx[i] * dt
          oy[i] += vy[i] * dt
          const o = Math.hypot(ox[i], oy[i])
          if (o > MAX_OFF) {
            ox[i] *= MAX_OFF / o
            oy[i] *= MAX_OFF / o
          }
        }
        px[i] = hx[i] + ox[i]
        py[i] = hy[i] + oy[i]
      }
      px[0] = hub[0]
      py[0] = hub[1]

      // ---- draw nodes ----
      for (let i = 1; i < N; i++) {
        const n = nodes[i]
        const el = nodeEls[i]
        const sc = Math.min(1, scale[i])
        const stretch = Math.min(1, Math.hypot(ox[i], oy[i]) / 8)
        el.setAttribute('cx', px[i])
        el.setAttribute('cy', py[i])
        el.setAttribute('r', Math.max(0, (i === hover ? 1.4 : 0.78 + stretch * 0.35) * sc))
        const g = glowEls[i]
        if (g && !n.hidden) {
          const tw = 0.5 + 0.5 * Math.sin(t * 1.6 + n.phase * 3)
          g.setAttribute('cx', px[i])
          g.setAttribute('cy', py[i])
          g.setAttribute('r', Math.max(0, (1.6 + tw * 1.1 + stretch * 1.2 + (i === hover ? 1 : 0)) * sc))
          g.setAttribute('opacity', (0.12 + tw * 0.18 + stretch * 0.25) * sc)
        }
      }

      // ---- draw edges ----
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i]
        const el = edgeEls[i]
        const k = reduce ? 1 : clamp01((t - e.delay) / 0.6)
        el.setAttribute('x1', px[e.a])
        el.setAttribute('y1', py[e.a])
        el.setAttribute('x2', px[e.a] + (px[e.b] - px[e.a]) * k)
        el.setAttribute('y2', py[e.a] + (py[e.b] - py[e.a]) * k)
        const lit = hover >= 0 && (e.a === hover || e.b === hover)
        // stretched edges glow brighter
        const len = Math.hypot(px[e.b] - px[e.a], py[e.b] - py[e.a])
        const strain = Math.min(1, Math.abs(len - e.rest) / (e.rest * 0.6 + 0.01))
        el.setAttribute('stroke-opacity', lit ? 0.95 : Math.min(1, e.op * (hover >= 0 ? 0.5 : 1) + strain * 0.5))
        el.setAttribute('stroke', lit ? '#F7931E' : strain > 0.35 ? '#8FB0FF' : '#4F80EA')
        el.setAttribute('stroke-width', lit ? 0.42 : 0.24 + strain * 0.12)
      }

      // ---- ambient pulses ----
      for (let i = 0; i < pulses.length; i++) {
        const p = pulses[i]
        const el = pulseEls[i]
        if (reduce) {
          el.setAttribute('opacity', 0)
          continue
        }
        p.p += dt * p.speed
        if (p.p > 1) {
          const e = edges[p.e]
          const at = p.dir === 1 ? e.b : e.a
          const opts = hover >= 0 ? adj[hover] : adj[at]
          p.e = opts.length && rand() < 0.8 ? opts[Math.floor(rand() * opts.length)] : Math.floor(rand() * edges.length)
          const ne = edges[p.e]
          p.dir = ne.a === at ? 1 : ne.b === at ? -1 : rand() < 0.5 ? 1 : -1
          p.p = 0
          p.speed = 0.35 + rand() * 0.5
        }
        const e = edges[p.e]
        const ready = t > e.delay + 0.6 && p.p >= 0
        const u = p.dir === 1 ? p.p : 1 - p.p
        const src = nodes[p.dir === 1 ? e.a : e.b]
        el.setAttribute('cx', px[e.a] + (px[e.b] - px[e.a]) * u)
        el.setAttribute('cy', py[e.a] + (py[e.b] - py[e.a]) * u)
        el.setAttribute('opacity', ready ? Math.sin(Math.PI * clamp01(p.p)) : 0)
        el.setAttribute('fill', src.hub ? '#FFC46B' : src.color)
      }

      // ---- burst pulses (from clicks) ----
      for (let i = 0; i < bursts.length; i++) {
        const b = bursts[i]
        const el = burstEls[i]
        if (!b.live) {
          el.setAttribute('opacity', 0)
          continue
        }
        b.p += dt * b.speed
        if (b.p >= 1) {
          const e = edges[b.e]
          const at = b.dir === 1 ? e.b : e.a
          b.live = false
          if (b.gen > 1) {
            // chain on to one random onward edge
            const opts = adj[at].filter((j) => j !== b.e)
            if (opts.length) {
              const j = opts[Math.floor(rand() * opts.length)]
              const ne = edges[j]
              Object.assign(b, { e: j, p: 0, dir: ne.a === at ? 1 : -1, gen: b.gen - 1, live: true })
            }
          }
          // a little kick where the pulse lands
          if (at > 0) {
            vx[at] += (rand() - 0.5) * 30
            vy[at] += (rand() - 0.5) * 30
          }
          if (!b.live) {
            el.setAttribute('opacity', 0)
            continue
          }
        }
        const e = edges[b.e]
        const u = b.dir === 1 ? b.p : 1 - b.p
        el.setAttribute('cx', px[e.a] + (px[e.b] - px[e.a]) * u)
        el.setAttribute('cy', py[e.a] + (py[e.b] - py[e.a]) * u)
        el.setAttribute('opacity', 0.95)
        el.setAttribute('fill', b.color)
      }

      // ---- shockwave ring ----
      if (ring) {
        ring.t += dt
        const k = ring.t / 0.9
        if (k >= 1) {
          ring = null
          ringEl.setAttribute('opacity', 0)
        } else {
          ringEl.setAttribute('cx', ring.x)
          ringEl.setAttribute('cy', ring.y)
          ringEl.setAttribute('r', 1 + (1 - (1 - k) ** 3) * 26)
          ringEl.setAttribute('opacity', (1 - k) * 0.8)
          ringEl.setAttribute('stroke-width', 0.6 * (1 - k) + 0.05)
        }
      }

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [graph, nodes, edges, hub])

  return (
    <svg
      ref={svgRef}
      className={`network interactive ${className}`}
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={label || 'Interactive network of research nodes: drag nodes, click to send pulses'}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerLeave}
    >
      <defs>
        <radialGradient id="hubGlow">
          <stop offset="0%" stopColor="#3E6FD8" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#3E6FD8" stopOpacity="0" />
        </radialGradient>
        <filter id="pulseBlur" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="0.35" />
        </filter>
      </defs>

      {/* invisible hit area so the whole box (not just the dots) reacts to the pointer */}
      <rect x={hub[0] - hw} y={hub[1] - hh} width={hw * 2} height={hh * 2} fill="transparent" />

      <circle cx={hub[0]} cy={hub[1]} r={hub[2] * 2.1} fill="url(#hubGlow)" className="hub-glow" />
      <circle data-ring="" cx={hub[0]} cy={hub[1]} r="0" fill="none" stroke="#8FB0FF" strokeWidth="0.4" opacity="0" />

      <g strokeLinecap="round">
        {edges.map((e, i) => (
          <line key={i} data-edge="" x1={hub[0]} y1={hub[1]} x2={hub[0]} y2={hub[1]} stroke="#4F80EA" strokeWidth="0.24" strokeOpacity="0" />
        ))}
      </g>

      <g>
        {nodes.map((n, i) => (
          <circle key={i} data-glow="" cx={n.x} cy={n.y} r="0" fill={n.hub || n.hidden ? 'none' : n.color} opacity="0" />
        ))}
      </g>

      <g filter="url(#pulseBlur)">
        {Array.from({ length: pulseCount }, (_, i) => (
          <circle key={i} data-pulse="" r="0.55" cx={hub[0]} cy={hub[1]} fill="#fff" opacity="0" />
        ))}
        {Array.from({ length: BURST }, (_, i) => (
          <circle key={`b${i}`} data-burst="" r="0.85" cx={hub[0]} cy={hub[1]} fill="#fff" opacity="0" />
        ))}
      </g>

      {/* Hub: dark core + orange ring + rotating dashed orbit */}
      <g className="hub" style={{ transformOrigin: `${hub[0]}px ${hub[1]}px` }}>
        <circle cx={hub[0]} cy={hub[1]} r={hub[2]} fill="#0F2150" fillOpacity=".6" stroke="#F7931E" strokeWidth=".45" />
        <circle cx={hub[0]} cy={hub[1]} r={hub[2] + 1.3} fill="none" stroke="#F7931E" strokeOpacity=".45" strokeWidth=".18" strokeDasharray="0.6 1.4" className="hub-orbit" style={{ transformOrigin: `${hub[0]}px ${hub[1]}px` }} />
        <circle cx={hub[0]} cy={hub[1]} r={Math.min(1.4, hub[2] * 0.25)} fill="#6B54C9" className="hub-core" style={{ transformOrigin: `${hub[0]}px ${hub[1]}px` }} />
      </g>

      <g pointerEvents="none">
        {nodes.map((n, i) => (
          <circle key={i} data-node="" cx={hub[0]} cy={hub[1]} r="0" fill={n.hub || n.hidden ? 'none' : n.color} />
        ))}
      </g>
    </svg>
  )
}
