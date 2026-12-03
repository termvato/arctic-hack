/* eslint-disable */
// @ts-nocheck: Framer code component (runs inside Framer, which provides "framer" and "framer-motion")
import { useEffect, useRef, type CSSProperties } from "react"
import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"

interface PrimordialSoupProps {
    cellCount: number
    inkColor: string
    limeColor: string
    limeShare: number
    speed: number
    repelRadius: number
    repelStrength: number
    style?: CSSProperties
}

interface Cell {
    x: number
    y: number
    vx: number
    vy: number
    r: number
    baseR: number
    alpha: number
    target: number
    state: number
    age: number
    life: number
    lime: boolean
    wob: number
}

function toRgb(input: string, fallback: number[]) {
    if (typeof input !== "string") return fallback
    const s = input.trim()
    if (s.indexOf("var(") === 0) return fallback
    if (s.charAt(0) === "#") {
        let h = s.slice(1)
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
        if (h.length >= 6) {
            const r = parseInt(h.slice(0, 2), 16)
            const g = parseInt(h.slice(2, 4), 16)
            const b = parseInt(h.slice(4, 6), 16)
            if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return [r, g, b]
        }
        return fallback
    }
    const m = s.match(/-?\d*\.?\d+/g)
    if (m && m.length >= 3) {
        const vals = m.slice(0, 3).map(Number)
        if (vals.some((x) => isNaN(x))) return fallback
        const isUnit =
            s.indexOf("display-p3") !== -1 ||
            (vals.every((x) => x <= 1) && s.indexOf(".") !== -1)
        return isUnit
            ? vals.map((x) => Math.round(x * 255))
            : vals.map((x) => Math.round(x))
    }
    return fallback
}

function rgba(rgb: number[], a: number) {
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, a))})`
}

function makeSprite(rgb: number[], size: number): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null
    const c = document.createElement("canvas")
    c.width = size
    c.height = size
    const g = c.getContext("2d")
    if (!g) return null
    const half = size / 2
    const grad = g.createRadialGradient(half, half, 0, half, half, half)
    grad.addColorStop(0, rgba(rgb, 0.1))
    grad.addColorStop(0.55, rgba(rgb, 0.06))
    grad.addColorStop(1, rgba(rgb, 0))
    g.fillStyle = grad
    g.beginPath()
    g.arc(half, half, half, 0, Math.PI * 2)
    g.fill()
    // membrane ring
    g.strokeStyle = rgba(rgb, 0.24)
    g.lineWidth = size * 0.022
    g.beginPath()
    g.arc(half, half, half * 0.74, 0, Math.PI * 2)
    g.stroke()
    // nucleus
    g.fillStyle = rgba(rgb, 0.16)
    g.beginPath()
    g.arc(half, half, half * 0.2, 0, Math.PI * 2)
    g.fill()
    return c
}

/**
 * Primordial Soup
 *
 * Hundreds of soft cells drifting, dividing and dissolving, pushed away by the pointer.
 *
 * @framerIntrinsicWidth 1200
 * @framerIntrinsicHeight 800
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function PrimordialSoup(props: PrimordialSoupProps) {
    const {
        cellCount = 110,
        inkColor = "#0E0E0C",
        limeColor = "#C6FF3D",
        limeShare = 12,
        speed = 1,
        repelRadius = 190,
        repelStrength = 1,
    } = props

    const hostRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const isStatic = useIsStaticRenderer()

    useEffect(() => {
        const host = hostRef.current
        const canvas = canvasRef.current
        if (!host || !canvas) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return

        const reduced =
            isStatic ||
            (typeof window !== "undefined" &&
                typeof window.matchMedia === "function" &&
                window.matchMedia("(prefers-reduced-motion: reduce)").matches)

        const SPRITE = 128
        const inkSprite = makeSprite(toRgb(inkColor, [14, 14, 12]), SPRITE)
        const limeSprite = makeSprite(toRgb(limeColor, [198, 255, 61]), SPRITE)

        let w = host.clientWidth || 1200
        let h = host.clientHeight || 800
        let dpr = 1
        let cells: Cell[] = []
        let raf = 0
        let visible = true
        let frame = 0
        const pointer = { x: -9999, y: -9999, active: false }

        const rnd = () => Math.random()

        function sizeCanvas() {
            if (!canvas || !ctx) return
            w = Math.max(1, host!.clientWidth)
            h = Math.max(1, host!.clientHeight)
            dpr = Math.min(
                2,
                typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1
            )
            canvas.width = Math.floor(w * dpr)
            canvas.height = Math.floor(h * dpr)
            canvas.style.width = w + "px"
            canvas.style.height = h + "px"
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        }

        function spawn(x?: number, y?: number, r?: number): Cell {
            const baseR = r ?? 9 + rnd() * 34
            return {
                x: x ?? rnd() * w,
                y: y ?? rnd() * h,
                vx: (rnd() - 0.5) * 0.28,
                vy: (rnd() - 0.5) * 0.28,
                r: baseR * 0.2,
                baseR,
                alpha: 0,
                target: 0.45 + rnd() * 0.55,
                state: 0,
                age: 0,
                life: 420 + rnd() * 900,
                lime: rnd() * 100 < limeShare,
                wob: rnd() * Math.PI * 2,
            }
        }

        function seed() {
            const target = Math.max(
                40,
                Math.round((cellCount * Math.min(w * h, 2200000)) / 1200000)
            )
            cells = []
            for (let i = 0; i < target; i++) {
                const c = spawn()
                c.alpha = c.target
                c.r = c.baseR
                c.state = 1
                c.age = rnd() * c.life
                cells.push(c)
            }
        }

        function step() {
            frame++
            const t = frame * 0.004 * speed
            const target = Math.max(
                40,
                Math.round((cellCount * Math.min(w * h, 2200000)) / 1200000)
            )
            const next: Cell[] = []
            for (let i = 0; i < cells.length; i++) {
                const c = cells[i]
                c.age += 1

                // flow field drift
                const fx = Math.sin(c.y * 0.0042 + t * 1.3 + c.wob) * 0.012
                const fy = Math.cos(c.x * 0.0038 - t * 1.1 + c.wob) * 0.012
                c.vx += fx * speed
                c.vy += fy * speed

                // pointer repulsion
                if (pointer.active) {
                    const dx = c.x - pointer.x
                    const dy = c.y - pointer.y
                    const d2 = dx * dx + dy * dy
                    const R = repelRadius
                    if (d2 < R * R && d2 > 0.01) {
                        const d = Math.sqrt(d2)
                        const f = (1 - d / R) * 0.9 * repelStrength
                        c.vx += (dx / d) * f
                        c.vy += (dy / d) * f
                    }
                }

                c.vx *= 0.975
                c.vy *= 0.975
                c.x += c.vx * speed
                c.y += c.vy * speed

                // soft wrap
                const m = c.baseR + 40
                if (c.x < -m) c.x = w + m
                if (c.x > w + m) c.x = -m
                if (c.y < -m) c.y = h + m
                if (c.y > h + m) c.y = -m

                if (c.state === 0) {
                    c.alpha += (c.target - c.alpha) * 0.035
                    c.r += (c.baseR - c.r) * 0.045
                    if (c.alpha > c.target - 0.02) c.state = 1
                } else if (c.state === 1) {
                    c.r =
                        c.baseR *
                        (1 + Math.sin(t * 2.2 + c.wob) * 0.045)
                    if (c.age > c.life) {
                        c.state = cells.length < target * 1.25 && rnd() < 0.62 ? 2 : 3
                        c.age = 0
                    }
                } else if (c.state === 2) {
                    // dividing: pinch then split
                    c.age += 1
                    const k = Math.min(1, c.age / 46)
                    c.r = c.baseR * (1 + k * 0.28)
                    if (k >= 1) {
                        const ang = rnd() * Math.PI * 2
                        const childR = c.baseR * 0.72
                        for (let s = -1; s <= 1; s += 2) {
                            const child = spawn(
                                c.x + Math.cos(ang) * childR * s * 0.6,
                                c.y + Math.sin(ang) * childR * s * 0.6,
                                childR
                            )
                            child.vx = c.vx + Math.cos(ang) * 0.55 * s
                            child.vy = c.vy + Math.sin(ang) * 0.55 * s
                            child.lime = c.lime && rnd() < 0.75
                            next.push(child)
                        }
                        continue
                    }
                } else {
                    // dissolving
                    c.alpha -= 0.012
                    c.r += 0.42
                    if (c.alpha <= 0) continue
                }
                next.push(c)
            }
            cells = next
            while (cells.length < target) cells.push(spawn())
            if (cells.length > target * 1.6) cells.length = Math.floor(target * 1.6)
        }

        function draw() {
            if (!ctx) return
            ctx.clearRect(0, 0, w, h)
            for (let i = 0; i < cells.length; i++) {
                const c = cells[i]
                const sprite = c.lime ? limeSprite : inkSprite
                if (!sprite) continue
                const d = c.r * 2
                ctx.globalAlpha = Math.max(0, Math.min(1, c.alpha))
                ctx.drawImage(sprite, c.x - c.r, c.y - c.r, d, d)
            }
            ctx.globalAlpha = 1
        }

        function loop() {
            if (visible && (typeof document === "undefined" || !document.hidden)) {
                step()
                draw()
            }
            raf = requestAnimationFrame(loop)
        }

        sizeCanvas()
        seed()

        if (reduced) {
            for (let i = 0; i < 160; i++) step()
            draw()
        } else {
            draw()
            raf = requestAnimationFrame(loop)
        }

        const ro =
            typeof ResizeObserver !== "undefined"
                ? new ResizeObserver(() => {
                      const pw = w
                      const ph = h
                      sizeCanvas()
                      if (Math.abs(pw - w) > 1 || Math.abs(ph - h) > 1) {
                          seed()
                          if (reduced) {
                              for (let i = 0; i < 160; i++) step()
                              draw()
                          }
                      }
                  })
                : null
        ro?.observe(host)

        const io =
            typeof IntersectionObserver !== "undefined"
                ? new IntersectionObserver(
                      (entries) => {
                          visible = entries.some((e) => e.isIntersecting)
                      },
                      { threshold: 0 }
                  )
                : null
        io?.observe(host)

        function onMove(e: PointerEvent) {
            const rect = host!.getBoundingClientRect()
            pointer.x = e.clientX - rect.left
            pointer.y = e.clientY - rect.top
            pointer.active = true
        }
        function onLeave() {
            pointer.active = false
            pointer.x = -9999
            pointer.y = -9999
        }

        if (!reduced && typeof window !== "undefined") {
            window.addEventListener("pointermove", onMove, { passive: true })
            window.addEventListener("pointerdown", onMove, { passive: true })
            host.addEventListener("pointerleave", onLeave)
        }

        return () => {
            cancelAnimationFrame(raf)
            ro?.disconnect()
            io?.disconnect()
            if (typeof window !== "undefined") {
                window.removeEventListener("pointermove", onMove)
                window.removeEventListener("pointerdown", onMove)
            }
            host.removeEventListener("pointerleave", onLeave)
        }
    }, [
        cellCount,
        inkColor,
        limeColor,
        limeShare,
        speed,
        repelRadius,
        repelStrength,
        isStatic,
    ])

    return (
        <div
            ref={hostRef}
            aria-hidden="true"
            style={{
                ...props.style,
                position: "relative",
                width: "100%",
                height: "100%",
                overflow: "hidden",
            }}
        >
            <canvas
                ref={canvasRef}
                style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    display: "block",
                }}
            />
        </div>
    )
}

addPropertyControls(PrimordialSoup, {
    cellCount: {
        type: ControlType.Number,
        title: "Cells",
        defaultValue: 110,
        min: 20,
        max: 600,
        step: 10,
    },
    inkColor: {
        type: ControlType.Color,
        title: "Ink",
        defaultValue: "#0E0E0C",
    },
    limeColor: {
        type: ControlType.Color,
        title: "Lime",
        defaultValue: "#C6FF3D",
    },
    limeShare: {
        type: ControlType.Number,
        title: "Lime %",
        defaultValue: 12,
        min: 0,
        max: 60,
        step: 1,
    },
    speed: {
        type: ControlType.Number,
        title: "Speed",
        defaultValue: 1,
        min: 0.2,
        max: 2.5,
        step: 0.1,
    },
    repelRadius: {
        type: ControlType.Number,
        title: "Repel R",
        defaultValue: 190,
        min: 40,
        max: 420,
        step: 10,
        unit: "px",
    },
    repelStrength: {
        type: ControlType.Number,
        title: "Repel",
        defaultValue: 1,
        min: 0,
        max: 3,
        step: 0.1,
    },
})
