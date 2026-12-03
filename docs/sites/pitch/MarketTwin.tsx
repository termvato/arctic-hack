/* eslint-disable */
// @ts-nocheck: Framer code component (runs inside Framer, which provides "framer" and "framer-motion")
import { useEffect, useRef, useState, startTransition, type CSSProperties } from "react"
import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"
import { useInView } from "framer-motion"

interface MarketTwinProps {
    curveCount: number
    inkColor: string
    mutedColor: string
    saleColor: string
    speed: number
    labelFont: CSSProperties
    style?: CSSProperties
}

const PRICES = [0.12, 0.3, 0.5, 0.7, 0.88] // positions on the price axis (0..1)
const DURATION = 11 // seconds of buyers per loop
const HOLD = 2.4
const VISITS_PER_SEC = 34

function rng(seed: number) {
    let s = seed >>> 0
    return function () {
        s = (s + 0x6d2b79f5) >>> 0
        let t = s
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

function toRgb(input: string, fallback: number[]) {
    if (typeof input !== "string") return fallback
    const s = input.trim()
    if (s.charAt(0) === "#") {
        let h = s.slice(1)
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
        if (h.length >= 6) {
            const v = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16))
            if (v.every((x) => !isNaN(x))) return v
        }
        return fallback
    }
    const m = s.match(/-?\d*\.?\d+/g)
    if (s.indexOf("var(") === -1 && m && m.length >= 3) {
        const vals = m.slice(0, 3).map(Number)
        const unit = s.indexOf("display-p3") !== -1
        return unit ? vals.map((x) => Math.round(x * 255)) : vals.map((x) => Math.round(x))
    }
    return fallback
}

function rgba(c: number[], a: number) {
    return `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`
}

// chance to buy at price x (0..1): a logistic demand curve
function demand(x: number, top: number, mid: number, slope: number) {
    return top / (1 + Math.exp((x - mid) / slope))
}

interface Curve {
    top: number
    mid: number
    slope: number
    logw: number
}

/**
 * Market Twin
 *
 * @framerIntrinsicWidth 560
 * @framerIntrinsicHeight 400
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function MarketTwin(props: MarketTwinProps) {
    const {
        curveCount = 200,
        inkColor = "#EDEDE8",
        mutedColor = "#6B6B66",
        saleColor = "#4ADE80",
        speed = 1,
        labelFont,
    } = props
    const isStatic = useIsStaticRenderer()
    const wrapRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const inView = useInView(wrapRef, { margin: "100px" })
    const [stats, setStats] = useState({ visits: 0, sales: 0, alive: 200 })
    const statsRef = useRef({ visits: 0, sales: 0, alive: 200 })

    useEffect(() => {
        const canvas = canvasRef.current
        const wrap = wrapRef.current
        if (!canvas || !wrap) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return
        const ink = toRgb(inkColor, [237, 237, 232])
        const muted = toRgb(mutedColor, [107, 107, 102])
        const sale = toRgb(saleColor, [74, 222, 128])
        const reduce =
            typeof window !== "undefined" &&
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        const K = Math.max(20, Math.min(400, Math.round(curveCount)))
        const truth = { top: 0.62, mid: 0.56, slope: 0.11 }

        let w = 0
        let h = 0
        function resize() {
            const rect = wrap!.getBoundingClientRect()
            const dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1)
            w = Math.max(10, rect.width)
            h = Math.max(10, rect.height)
            canvas!.width = Math.round(w * dpr)
            canvas!.height = Math.round(h * dpr)
            canvas!.style.width = w + "px"
            canvas!.style.height = h + "px"
            ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
        }
        resize()

        let curves: Curve[] = []
        let visits = PRICES.map(() => 0)
        let sales = PRICES.map(() => 0)
        let r = rng(11)
        let pulses: { i: number; t: number }[] = []
        let carry = 0
        function reset(seed: number) {
            const cr = rng(3)
            curves = []
            for (let k = 0; k < K; k++) {
                curves.push({
                    top: 0.2 + cr() * 0.75,
                    mid: 0.15 + cr() * 0.8,
                    slope: 0.05 + cr() * 0.2,
                    logw: 0,
                })
            }
            visits = PRICES.map(() => 0)
            sales = PRICES.map(() => 0)
            r = rng(seed)
            pulses = []
            carry = 0
        }
        reset(11)

        function observe(i: number, bought: boolean) {
            visits[i] += 1
            if (bought) sales[i] += 1
            const x = PRICES[i]
            for (const c of curves) {
                const p = Math.min(0.995, Math.max(0.005, demand(x, c.top, c.mid, c.slope)))
                c.logw += 0.55 * (bought ? Math.log(p) : Math.log(1 - p))
            }
        }

        // plot area
        const pad = { l: 34, r: 14, t: 40, b: 62 }
        function X(x: number) {
            return pad.l + x * (w - pad.l - pad.r)
        }
        function Y(y: number) {
            return h - pad.b - y * (h - pad.t - pad.b)
        }

        function draw(now: number) {
            ctx!.clearRect(0, 0, w, h)
            // axes
            ctx!.strokeStyle = rgba(ink, 0.18)
            ctx!.lineWidth = 1
            ctx!.beginPath()
            ctx!.moveTo(pad.l, pad.t)
            ctx!.lineTo(pad.l, h - pad.b)
            ctx!.lineTo(w - pad.r, h - pad.b)
            ctx!.stroke()

            let maxw = -Infinity
            for (const c of curves) if (c.logw > maxw) maxw = c.logw
            let sum = 0
            const ws = curves.map((c) => {
                const v = Math.exp(c.logw - maxw)
                sum += v
                return v
            })
            let alive = 0
            const steps = 48
            curves.forEach((c, k) => {
                const wn = ws[k] / sum
                const rel = ws[k] // 0..1 relative to best
                if (rel > 0.02) alive++
                const a = 0.05 + 0.9 * Math.pow(rel, 0.7)
                if (a < 0.03) return
                ctx!.beginPath()
                for (let s = 0; s <= steps; s++) {
                    const x = s / steps
                    const y = demand(x, c.top, c.mid, c.slope)
                    if (s === 0) ctx!.moveTo(X(x), Y(y))
                    else ctx!.lineTo(X(x), Y(y))
                }
                const strong = rel > 0.35
                ctx!.strokeStyle = strong ? rgba(ink, Math.min(0.85, a)) : rgba(muted, Math.min(0.55, a))
                ctx!.lineWidth = strong ? 1.3 : 1
                ctx!.stroke()
                void wn
            })

            // observed buy rates at each price
            PRICES.forEach((x, i) => {
                const n = visits[i]
                if (n === 0) return
                const rate = sales[i] / n
                const rr = 3 + Math.min(5, Math.sqrt(n) * 0.6)
                ctx!.beginPath()
                ctx!.arc(X(x), Y(rate), rr, 0, Math.PI * 2)
                ctx!.fillStyle = rgba(sale, 0.95)
                ctx!.fill()
            })
            // fresh sale pulses
            pulses = pulses.filter((p) => now - p.t < 0.7)
            pulses.forEach((p) => {
                const k = (now - p.t) / 0.7
                const x = PRICES[p.i]
                const rate = visits[p.i] ? sales[p.i] / visits[p.i] : 0
                ctx!.beginPath()
                ctx!.arc(X(x), Y(rate), 4 + 14 * k, 0, Math.PI * 2)
                ctx!.strokeStyle = rgba(sale, 0.7 * (1 - k))
                ctx!.lineWidth = 1.2
                ctx!.stroke()
            })

            const tv = visits.reduce((a, b) => a + b, 0)
            const ts = sales.reduce((a, b) => a + b, 0)
            const cur = statsRef.current
            if (cur.visits !== tv || cur.sales !== ts || cur.alive !== alive) {
                const next = { visits: tv, sales: ts, alive }
                statsRef.current = next
                startTransition(() => setStats(next))
            }
        }

        function simulate(dt: number, now: number) {
            carry += dt * VISITS_PER_SEC
            while (carry >= 1) {
                carry -= 1
                const i = Math.floor(r() * PRICES.length)
                const p = demand(PRICES[i], truth.top, truth.mid, truth.slope)
                const bought = r() < p
                observe(i, bought)
                if (bought) pulses.push({ i, t: now })
            }
        }

        if (isStatic || reduce || !inView) {
            // static state: what the twin believes after a round of buyers
            const sr = rng(5)
            for (let k = 0; k < 160; k++) {
                const i = Math.floor(sr() * PRICES.length)
                observe(i, sr() < demand(PRICES[i], truth.top, truth.mid, truth.slope))
            }
            draw(0)
            return
        }

        let raf = 0
        let last = 0
        let clock = 0
        let loopN = 0
        function frame(ts: number) {
            const now = ts / 1000
            const dt = last ? Math.min(0.05, now - last) * Math.max(0.2, speed) : 0
            last = now
            clock += dt
            if (clock < DURATION) simulate(dt, clock)
            else if (clock > DURATION + HOLD) {
                loopN++
                reset(11 + loopN)
                clock = 0
            }
            draw(clock)
            raf = requestAnimationFrame(frame)
        }
        raf = requestAnimationFrame(frame)
        let ro: ResizeObserver | null = null
        if (typeof ResizeObserver !== "undefined") {
            ro = new ResizeObserver(() => resize())
            ro.observe(wrap)
        }
        return () => {
            cancelAnimationFrame(raf)
            if (ro) ro.disconnect()
        }
    }, [isStatic, inView, curveCount, inkColor, mutedColor, saleColor, speed])

    const label: CSSProperties = {
        position: "absolute",
        color: mutedColor,
        fontSize: 11,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        ...labelFont,
    }

    return (
        <div
            ref={wrapRef}
            role="img"
            aria-label="Two hundred candidate demand curves. As buyers visit and buy at different prices, the curves that disagree with what happened fade away."
            style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", ...props.style }}
        >
            <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, display: "block" }} />
            <div style={{ ...label, right: 14, bottom: 40 }}>Price →</div>
            <div style={{ ...label, left: 42, top: 14 }}>↑ Chance to buy</div>
            <div style={{ ...label, left: 34, right: 14, bottom: 10, textTransform: "none", letterSpacing: "0.02em" }}>
                <span style={{ color: inkColor, fontVariantNumeric: "tabular-nums" }}>{stats.visits}</span> visits ·{" "}
                <span style={{ color: saleColor, fontVariantNumeric: "tabular-nums" }}>{stats.sales}</span> sales ·{" "}
                <span style={{ color: inkColor, fontVariantNumeric: "tabular-nums" }}>{stats.alive}</span> curves alive
            </div>
        </div>
    )
}

addPropertyControls(MarketTwin, {
    curveCount: { type: ControlType.Number, title: "Curves", defaultValue: 200, min: 20, max: 400, step: 10 },
    inkColor: { type: ControlType.Color, title: "Ink", defaultValue: "#EDEDE8" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6B6B66" },
    saleColor: { type: ControlType.Color, title: "Sale", defaultValue: "#4ADE80" },
    speed: { type: ControlType.Number, title: "Speed", defaultValue: 1, min: 0.25, max: 3, step: 0.05 },
    labelFont: {
        type: ControlType.Font,
        title: "Label Font",
        controls: "extended",
        defaultFontType: "monospace",
        defaultValue: { fontSize: "11px", letterSpacing: "0.06em", lineHeight: "1.3em" },
    },
})
