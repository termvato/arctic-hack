/* eslint-disable */
// @ts-nocheck: Framer code component (runs inside Framer, which provides "framer" and "framer-motion")
import { useEffect, useRef, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"

interface EvolutionScrollProps {
    inkColor: string
    limeColor: string
    paperColor: string
    serifFamily: string
    sansFamily: string
    monoFamily: string
    specimenLabel: string
    style?: CSSProperties
}

const PHASES = [
    {
        n: "01",
        title: "Imagine",
        sub: "One idea becomes 24 versions. A different price, a different buyer, a different format.",
        from: 0.0,
        to: 0.28,
    },
    {
        n: "02",
        title: "Sell for real",
        sub: "The five most promising go on sale. Real pages, real checkouts.",
        from: 0.28,
        to: 0.58,
    },
    {
        n: "03",
        title: "Learn",
        sub: "Buyers decide, not opinions. What sells glows. What does not, dissolves.",
        from: 0.58,
        to: 0.82,
    },
    {
        n: "04",
        title: "Repeat",
        sub: "Survivors divide into the next round. The idea gets better every generation.",
        from: 0.82,
        to: 1.0,
    },
]

const WINNERS = [2, 6, 11, 15, 20]
const PRICES = ["€9", "€19", "€29", "€39", "€49", "€79"]
const MARKET_TAGS = [
    "checklist · ops leads",
    "template · agencies",
    "guide · founders",
    "dataset · analysts",
    "tool · freelancers",
]
const MARKET_TAGS_SHORT = [
    "checklist",
    "template",
    "guide",
    "dataset",
    "tool",
]

function clamp01(v: number) {
    return v < 0 ? 0 : v > 1 ? 1 : v
}
function ease(v: number) {
    const t = clamp01(v)
    return 1 - Math.pow(1 - t, 3)
}
function lerp(a: number, b: number, t: number) {
    return a + (b - a) * t
}
function hash(i: number, s: number) {
    const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453
    return x - Math.floor(x)
}
function toRgb(input: string, fallback: number[]) {
    if (typeof input !== "string") return fallback
    const s = input.trim()
    if (s.indexOf("var(") === 0) return fallback
    if (s.charAt(0) === "#") {
        let h = s.slice(1)
        if (h.length === 3)
            h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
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
        return isUnit ? vals.map((x) => Math.round(x * 255)) : vals.map((x) => Math.round(x))
    }
    return fallback
}

function rgba(rgb: number[], a: number) {
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, a))})`
}

/**
 * Evolution (scroll pinned)
 *
 * A scroll-driven generation of an idea: split, sell, learn, repeat.
 *
 * @framerIntrinsicWidth 1200
 * @framerIntrinsicHeight 3200
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function EvolutionScroll(props: EvolutionScrollProps) {
    const {
        inkColor = "#0E0E0C",
        limeColor = "#C6FF3D",
        paperColor = "#F3F1EA",
        serifFamily = "Boska, Georgia, serif",
        sansFamily = "General Sans, Inter, sans-serif",
        monoFamily = "JetBrains Mono, ui-monospace, monospace",
        specimenLabel = "SPECIMEN 001",
    } = props

    const INK = toRgb(inkColor, [14, 14, 12])
    const LIME = toRgb(limeColor, [198, 255, 61])

    const hostRef = useRef<HTMLDivElement>(null)
    const panelRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const progressRef = useRef(0)
    const [phase, setPhase] = useState(0)
    const isStatic = useIsStaticRenderer()

    useEffect(() => {
        const host = hostRef.current
        const panel = panelRef.current
        const canvas = canvasRef.current
        if (!host || !panel || !canvas) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return

        const reduced =
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches

        let w = 1200
        let h = 800
        let dpr = 1
        let raf = 0
        let visible = true
        let lastPhase = -1

        function sizeCanvas() {
            if (!canvas || !ctx || !panel) return
            w = Math.max(1, panel.clientWidth)
            h = Math.max(1, panel.clientHeight)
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

        function blob(
            x: number,
            y: number,
            r: number,
            alpha: number,
            lime: boolean,
            glow: number
        ) {
            if (!ctx) return
            const color = lime ? LIME : INK
            if (glow > 0) {
                const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.5)
                g.addColorStop(0, rgba(LIME, 0.24 * glow * alpha))
                g.addColorStop(1, rgba(LIME, 0))
                ctx.fillStyle = g
                ctx.beginPath()
                ctx.arc(x, y, r * 2.5, 0, Math.PI * 2)
                ctx.fill()
            }
            ctx.fillStyle = rgba(color, (lime ? 0.42 : 0.13) * alpha)
            ctx.beginPath()
            ctx.arc(x, y, r, 0, Math.PI * 2)
            ctx.fill()
            ctx.strokeStyle = rgba(color, (lime ? 0.95 : 0.55) * alpha)
            ctx.lineWidth = 1.2
            ctx.beginPath()
            ctx.arc(x, y, r, 0, Math.PI * 2)
            ctx.stroke()
            ctx.fillStyle = rgba(color, (lime ? 0.9 : 0.4) * alpha)
            ctx.beginPath()
            ctx.arc(x, y, Math.max(1, r * 0.17), 0, Math.PI * 2)
            ctx.fill()
        }

        function label(
            text: string,
            x: number,
            y: number,
            size: number,
            alpha: number,
            color: number[],
            align: CanvasTextAlign
        ) {
            if (!ctx || alpha <= 0.01) return
            ctx.font = `${size}px ${monoFamily}`
            ctx.textAlign = align
            ctx.textBaseline = "middle"
            ctx.fillStyle = rgba(color, alpha)
            ctx.fillText(text, x, y)
        }

        function render(p: number) {
            if (!ctx) return
            ctx.clearRect(0, 0, w, h)

            const narrow = w < 760
            const cols = narrow ? 4 : 6
            const rows = Math.ceil(24 / cols)
            const gx = narrow ? Math.min(w * 0.2, 80) : Math.min(w * 0.138, 168)
            const gy = narrow ? Math.min(h * 0.068, 56) : Math.min(h * 0.084, 82)
            const cloudCY = h * 0.52
            const marketY = h * 0.26
            const ms = narrow ? Math.min(w * 0.2, 84) : Math.min(w * 0.16, 185)
            const rScale = narrow ? 0.58 : 1
            const tags = narrow ? MARKET_TAGS_SHORT : MARKET_TAGS

            const tA = clamp01(p / 0.28)
            const tB = clamp01((p - 0.26) / 0.32)
            const tBuy = clamp01((p - 0.3) / 0.38)
            const tC = clamp01((p - 0.56) / 0.24)
            const tD = clamp01((p - 0.8) / 0.2)

            // ---- positions of the 24 variants
            const vx: number[] = []
            const vy: number[] = []
            const vr: number[] = []
            const va: number[] = []
            for (let i = 0; i < 24; i++) {
                const col = i % cols
                const row = Math.floor(i / cols)
                const tx =
                    w / 2 +
                    (col - (cols - 1) / 2) * gx +
                    (hash(i, 1) - 0.5) * gx * 0.2
                const ty =
                    cloudCY +
                    (row - (rows - 1) / 2) * gy +
                    (hash(i, 2) - 0.5) * gy * 0.22
                const ai = ease(clamp01((tA - 0.1 - (i / 24) * 0.5) / 0.34))
                vx[i] = lerp(w / 2, tx, ai)
                vy[i] = lerp(cloudCY, ty, ai)
                vr[i] = (13 + hash(i, 3) * 11) * rScale * (0.35 + 0.65 * ai)
                va[i] = ai
            }

            // ---- splitting lines from the origin idea
            ctx.lineWidth = 1
            for (let i = 0; i < 24; i++) {
                if (va[i] <= 0.02) continue
                ctx.strokeStyle = rgba(INK, 0.065 * va[i] * (1 - tB * 0.7))
                ctx.beginPath()
                ctx.moveTo(w / 2, cloudCY)
                ctx.lineTo(vx[i], vy[i])
                ctx.stroke()
            }

            // ---- the origin idea cell
            const ideaA = clamp01(1 - (tA - 0.12) / 0.5)
            if (ideaA > 0.01) {
                const ir = (42 - 22 * clamp01(tA / 0.6)) * rScale
                blob(w / 2, cloudCY, ir, ideaA, false, 0)
                label(
                    "YOUR IDEA",
                    w / 2,
                    cloudCY - ir - 16,
                    narrow ? 9 : 10,
                    ideaA * 0.8,
                    INK,
                    "center"
                )
            }

            // ---- market line
            const mlA = clamp01((tB - 0.05) / 0.25) * (1 - tD * 0.25)
            if (mlA > 0.01) {
                ctx.save()
                ctx.setLineDash([2, 6])
                ctx.strokeStyle = rgba(INK, 0.3 * mlA)
                ctx.lineWidth = 1
                ctx.beginPath()
                ctx.moveTo(narrow ? 16 : 48, marketY)
                ctx.lineTo(w - (narrow ? 16 : 48), marketY)
                ctx.stroke()
                ctx.restore()
                label(
                    "MARKET · REAL CHECKOUTS",
                    narrow ? 16 : 48,
                    narrow ? marketY - 30 : marketY - 16,
                    narrow ? 9 : 10,
                    0.55 * mlA,
                    INK,
                    "left"
                )
            }

            // ---- buyers streaming in
            if (tBuy > 0.01) {
                const count = narrow ? 30 : 52
                for (let j = 0; j < count; j++) {
                    const sj = hash(j, 7)
                    const k = Math.floor(hash(j, 8) * 5)
                    const side = j % 2 === 0 ? -1 : 1
                    const u = clamp01((tBuy - 0.1 - sj * 0.55) / 0.36)
                    if (u <= 0 || u >= 1) continue
                    const sx = side < 0 ? -30 : w + 30
                    const sy = marketY + (hash(j, 9) - 0.5) * h * 0.34
                    const txp = w / 2 + (k - 2) * ms + (hash(j, 11) - 0.5) * 18
                    const typ = marketY + (hash(j, 10) - 0.5) * 24
                    const x = lerp(sx, txp, ease(u))
                    const y = lerp(sy, typ, ease(u))
                    const bought = hash(j, 12) < 0.34 && k < 3
                    const a = Math.sin(Math.PI * u) * 0.9
                    ctx.fillStyle = rgba(
                        bought ? LIME : INK,
                        bought ? a : a * 0.45
                    )
                    ctx.beginPath()
                    ctx.arc(x, y, bought ? 3 : 2.2, 0, Math.PI * 2)
                    ctx.fill()
                }
                label(
                    "BUYERS",
                    narrow ? 16 : 48,
                    narrow ? marketY + 48 : marketY + 36,
                    narrow ? 9 : 10,
                    0.4 * clamp01(tBuy * 2),
                    INK,
                    "left"
                )
            }

            // ---- draw the 24 variants (non-selected dim away)
            for (let i = 0; i < 24; i++) {
                const k = WINNERS.indexOf(i)
                if (k >= 0) continue
                const dim = 1 - 0.78 * ease(tB)
                if (va[i] * dim <= 0.02) continue
                blob(vx[i], vy[i], vr[i], va[i] * dim, false, 0)
                if (!narrow)
                    label(
                        PRICES[Math.floor(hash(i, 4) * PRICES.length)],
                        vx[i],
                        vy[i] + vr[i] + 11,
                        9,
                        va[i] * dim * 0.75,
                        INK,
                        "center"
                    )
            }

            // ---- the five that go on sale
            for (let k = 0; k < WINNERS.length; k++) {
                const i = WINNERS[k]
                const wi = ease(clamp01((tB - k * 0.05) / 0.45))
                const mx = w / 2 + (k - 2) * ms
                const x = lerp(vx[i], mx, wi)
                const y = lerp(vy[i], marketY, wi)
                const seller = k < 3
                const rRaw =
                    vr[i] *
                    (1 + (narrow ? 0.45 : 0.85) * wi) *
                    (seller ? 1 + 0.25 * tC : 1)
                const r = Math.min(rRaw, ms * 0.4)

                // trail
                if (wi > 0.02 && wi < 0.999) {
                    ctx.strokeStyle = rgba(INK, 0.16 * (1 - wi))
                    ctx.lineWidth = 1
                    ctx.beginPath()
                    ctx.moveTo(vx[i], vy[i])
                    ctx.lineTo(x, y)
                    ctx.stroke()
                }

                if (seller) {
                    blob(x, y, r, va[i], tC > 0.02, tC)
                    if (tC > 0.15) {
                        const pulse = 1 + 0.12 * Math.sin(p * 60 + k)
                        ctx.strokeStyle = rgba(LIME, 0.5 * tC)
                        ctx.lineWidth = 1
                        ctx.beginPath()
                        ctx.arc(x, y, r * 1.7 * pulse, 0, Math.PI * 2)
                        ctx.stroke()
                    }
                    label(
                        tC > 0.35 ? `SOLD ${3 + k * 2}` : tags[k],
                        x,
                        y + r + (narrow ? 14 : 18),
                        narrow ? 8 : 10,
                        clamp01(wi * 1.2) * 0.85,
                        INK,
                        "center"
                    )
                } else {
                    const dead = tC
                    const a = va[i] * (1 - dead)
                    if (a > 0.01) {
                        ctx.save()
                        if (dead > 0.03) ctx.setLineDash([3, 4])
                        blob(x, y, r + dead * 26, a, false, 0)
                        ctx.restore()
                    }
                    label(
                        dead > 0.25 ? "NO SALE" : tags[k],
                        x,
                        y + r + (narrow ? 14 : 18),
                        narrow ? 8 : 10,
                        clamp01(wi * 1.2) * 0.8 * (1 - dead),
                        INK,
                        "center"
                    )
                }
            }

            // ---- survivors divide into the next round
            if (tD > 0.01) {
                for (let k = 0; k < 3; k++) {
                    const i = WINNERS[k]
                    const mx = w / 2 + (k - 2) * ms
                    const pr = vr[i] * 1.85 * 1.25
                    for (let s = -1; s <= 1; s += 2) {
                        const cxT = mx + s * (narrow ? 42 : 76)
                        const cyT = cloudCY - gy * 1.55
                        const e = ease(tD)
                        const x = lerp(mx, cxT, e)
                        const y = lerp(marketY, cyT, e)
                        ctx.strokeStyle = rgba(LIME, 0.4 * tD)
                        ctx.lineWidth = 1
                        ctx.beginPath()
                        ctx.moveTo(mx, marketY)
                        ctx.lineTo(x, y)
                        ctx.stroke()
                        blob(x, y, pr * 0.6 * (0.4 + 0.6 * e), tD, true, 0.3 * tD)
                    }
                }
                label(
                    "NEXT ROUND",
                    w / 2,
                    cloudCY - gy * 1.55 + (narrow ? 34 : 46),
                    narrow ? 9 : 10,
                    0.7 * tD,
                    INK,
                    "center"
                )
            }
        }

        function tick() {
            if (!host || !panel) return
            const vh =
                typeof window !== "undefined" ? window.innerHeight : h || 800
            const rect = host.getBoundingClientRect()
            const total = Math.max(1, rect.height - vh)
            const p = clamp01(-rect.top / total)
            progressRef.current = p
            const offset = Math.max(0, Math.min(total, -rect.top))
            panel.style.transform = `translate3d(0, ${offset}px, 0)`
            if (panel.clientHeight !== vh) {
                panel.style.height = vh + "px"
                sizeCanvas()
            }
            render(p)
            let idx = 0
            for (let i = 0; i < PHASES.length; i++) if (p >= PHASES[i].from) idx = i
            if (idx !== lastPhase) {
                lastPhase = idx
                setPhase(idx)
            }
        }

        function loop() {
            if (visible && (typeof document === "undefined" || !document.hidden)) {
                tick()
            }
            raf = requestAnimationFrame(loop)
        }

        const vh0 = typeof window !== "undefined" ? window.innerHeight : 800
        panel.style.height = vh0 + "px"
        sizeCanvas()

        if (reduced) {
            render(0.72)
            setPhase(2)
            const onScrollStatic = () => {
                const vh =
                    typeof window !== "undefined" ? window.innerHeight : 800
                const rect = host.getBoundingClientRect()
                const total = Math.max(1, rect.height - vh)
                const offset = Math.max(0, Math.min(total, -rect.top))
                panel.style.transform = `translate3d(0, ${offset}px, 0)`
            }
            onScrollStatic()
            window.addEventListener("scroll", onScrollStatic, { passive: true })
            window.addEventListener("resize", onScrollStatic)
            return () => {
                window.removeEventListener("scroll", onScrollStatic)
                window.removeEventListener("resize", onScrollStatic)
            }
        }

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

        const onResize = () => {
            const vh =
                typeof window !== "undefined" ? window.innerHeight : 800
            panel.style.height = vh + "px"
            sizeCanvas()
            tick()
        }
        window.addEventListener("resize", onResize)

        tick()
        raf = requestAnimationFrame(loop)

        return () => {
            cancelAnimationFrame(raf)
            io?.disconnect()
            window.removeEventListener("resize", onResize)
        }
    }, [inkColor, limeColor, paperColor, monoFamily, isStatic, INK[0], INK[1], INK[2], LIME[0], LIME[1], LIME[2]])

    const current = PHASES[phase] ?? PHASES[0]

    return (
        <div
            ref={hostRef}
            style={{
                ...props.style,
                position: "relative",
                width: "100%",
                height: "100%",
                overflow: "hidden",
                background: paperColor,
            }}
        >
            <div
                ref={panelRef}
                style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: "100vh",
                    overflow: "hidden",
                    willChange: "transform",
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

                {/* lab header */}
                <div
                    style={{
                        position: "absolute",
                        top: "clamp(20px, 4vh, 48px)",
                        left: "clamp(16px, 4vw, 48px)",
                        right: "clamp(16px, 4vw, 48px)",
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 16,
                        fontFamily: monoFamily,
                        fontSize: 11,
                        letterSpacing: "0.16em",
                        textTransform: "uppercase",
                        color: rgba(INK, 0.5),
                    }}
                >
                    <span>{specimenLabel}</span>
                    <span
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 14,
                        }}
                    >
                        <span
                            style={{ display: "flex", gap: 6, alignItems: "center" }}
                        >
                            {PHASES.map((ph, i) => (
                                <span
                                    key={ph.n}
                                    style={{
                                        width: i === phase ? 30 : 12,
                                        height: 3,
                                        borderRadius: 2,
                                        background:
                                            i === phase
                                                ? limeColor
                                                : rgba(INK, 0.2),
                                        transition:
                                            "width 300ms ease, background 300ms ease",
                                    }}
                                />
                            ))}
                        </span>
                        <span>{phase >= 3 ? "ROUND 04" : "ROUND 03"}</span>
                    </span>
                </div>

                {/* caption */}
                <div
                    style={{
                        position: "absolute",
                        bottom: "clamp(24px, 6vh, 64px)",
                        left: "clamp(16px, 4vw, 48px)",
                        right: "clamp(16px, 4vw, 48px)",
                        display: "flex",
                        alignItems: "flex-end",
                        justifyContent: "space-between",
                        gap: 24,
                        flexWrap: "wrap",
                    }}
                >
                    <div style={{ maxWidth: 560, minWidth: 220 }}>
                        <div
                            style={{
                                fontFamily: monoFamily,
                                fontSize: 11,
                                letterSpacing: "0.16em",
                                color: rgba(INK, 0.45),
                                marginBottom: 10,
                            }}
                        >
                            {current.n} / 04
                        </div>
                        <div
                            style={{
                                fontFamily: serifFamily,
                                fontWeight: 500,
                                fontSize: "clamp(38px, 6vw, 84px)",
                                lineHeight: 0.95,
                                letterSpacing: "-0.02em",
                                color: inkColor,
                            }}
                        >
                            {current.title}
                        </div>
                        <div
                            style={{
                                fontFamily: sansFamily,
                                fontSize: "clamp(14px, 1.2vw, 17px)",
                                lineHeight: 1.45,
                                marginTop: 14,
                                color: rgba(INK, 0.62),
                            }}
                        >
                            {current.sub}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

addPropertyControls(EvolutionScroll, {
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
    paperColor: {
        type: ControlType.Color,
        title: "Paper",
        defaultValue: "#F3F1EA",
    },
    serifFamily: {
        type: ControlType.String,
        title: "Serif",
        defaultValue: "Boska, Georgia, serif",
    },
    sansFamily: {
        type: ControlType.String,
        title: "Sans",
        defaultValue: "General Sans, Inter, sans-serif",
    },
    monoFamily: {
        type: ControlType.String,
        title: "Mono",
        defaultValue: "JetBrains Mono, ui-monospace, monospace",
    },
    specimenLabel: {
        type: ControlType.String,
        title: "Specimen",
        defaultValue: "SPECIMEN 001",
    },
})
