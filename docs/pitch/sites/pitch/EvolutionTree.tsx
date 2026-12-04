/* eslint-disable */
// @ts-nocheck: Framer code component (runs inside Framer, which provides "framer" and "framer-motion")
import { useEffect, useRef, useState, startTransition, type CSSProperties } from "react"
import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"
import { useInView } from "framer-motion"

interface EvolutionTreeProps {
    inkColor: string
    mutedColor: string
    saleColor: string
    deathColor: string
    generations: number
    speed: number
    showCaption: boolean
    captionFont: CSSProperties
    style?: CSSProperties
}

const N = 24
const PICK = 5
// phase lengths in seconds per generation
const T_SPAWN = 1.4
const T_SCREEN = 1.3
const T_SELL = 2.2
const T_JUDGE = 1.4
const T_GEN = T_SPAWN + T_SCREEN + T_SELL + T_JUDGE
const T_HOLD = 3.2
const T_FADE = 0.8

const CAPTIONS = [
    "01  Your idea mutates into 24 versions: price, audience, format, pitch",
    "02  The market twin screens them and picks the best bets",
    "03  The best bets go on sale. Buyers pay through a real checkout",
    "04  Losers die. Winners breed the next generation",
]
const FINAL = "After a few rounds: which version to launch, for whom, at what price"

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

interface Gen {
    parents: number[] // parent index in previous gen (or -1 for idea)
    score: number[] // twin's predicted appeal 0..1
    picked: number[]
    sales: number[] // per index, only picked have sales
    winners: number[]
    dead: number[]
}

function buildGens(count: number): Gen[] {
    const r = rng(7)
    const gens: Gen[] = []
    let prevWinners: number[] = []
    for (let g = 0; g < count; g++) {
        const parents: number[] = []
        for (let i = 0; i < N; i++) {
            if (g === 0) parents.push(-1)
            else parents.push(i < N / 2 ? prevWinners[0] : prevWinners[1])
        }
        const score = parents.map(() => 0.15 + r() * 0.85)
        const order = score.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0])
        const picked = order.slice(0, PICK).map((x) => x[1]).sort((a, b) => a - b)
        const sales = new Array(N).fill(0)
        picked.forEach((i) => {
            sales[i] = Math.floor(r() * 4)
        })
        // make sure there are two clear winners and at least one death
        const byPerf = picked.slice().sort((a, b) => sales[b] - sales[a] || score[b] - score[a])
        sales[byPerf[0]] = Math.max(sales[byPerf[0]], 4)
        sales[byPerf[1]] = Math.max(sales[byPerf[1]], 3)
        sales[byPerf[4]] = 0
        sales[byPerf[3]] = Math.min(sales[byPerf[3]], 1)
        const winners = [byPerf[0], byPerf[1]].sort((a, b) => a - b)
        const dead = [byPerf[4]]
        if (sales[byPerf[3]] === 0) dead.push(byPerf[3])
        gens.push({ parents, score, picked, sales, winners, dead })
        prevWinners = winners
    }
    return gens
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

function clamp01(x: number) {
    return x < 0 ? 0 : x > 1 ? 1 : x
}

function ease(x: number) {
    const t = clamp01(x)
    return 1 - Math.pow(1 - t, 3)
}

/**
 * Evolution Tree
 *
 * @framerIntrinsicWidth 1000
 * @framerIntrinsicHeight 520
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function EvolutionTree(props: EvolutionTreeProps) {
    const {
        inkColor = "#EDEDE8",
        mutedColor = "#6B6B66",
        saleColor = "#4ADE80",
        deathColor = "#F87171",
        generations = 3,
        speed = 1,
        showCaption = true,
        captionFont,
    } = props
    const isStatic = useIsStaticRenderer()
    const wrapRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const inView = useInView(wrapRef, { margin: "100px" })
    const [caption, setCaption] = useState(0)
    const captionRef = useRef(0)

    useEffect(() => {
        const canvas = canvasRef.current
        const wrap = wrapRef.current
        if (!canvas || !wrap) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return
        const G = Math.max(1, Math.min(4, Math.round(generations)))
        const gens = buildGens(G)
        const ink = toRgb(inkColor, [237, 237, 232])
        const muted = toRgb(mutedColor, [107, 107, 102])
        const sale = toRgb(saleColor, [74, 222, 128])
        const death = toRgb(deathColor, [248, 113, 113])
        const reduce =
            typeof window !== "undefined" &&
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        const total = G * T_GEN + T_HOLD + T_FADE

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

        function colX(g: number) {
            // g = -1 is the idea
            const left = w * 0.07
            const right = w * 0.93
            return left + ((g + 1) / G) * (right - left)
        }
        function rowY(i: number) {
            const top = h * 0.08
            const bottom = h * (showCaption ? 0.8 : 0.92)
            return top + (i / (N - 1)) * (bottom - top)
        }
        const ideaY = () => (rowY(0) + rowY(N - 1)) / 2

        function draw(t: number) {
            ctx!.clearRect(0, 0, w, h)
            const unit = Math.max(2.2, Math.min(w, h) / 120)
            const fadeAll = t > G * T_GEN + T_HOLD ? 1 - clamp01((t - G * T_GEN - T_HOLD) / T_FADE) : 1

            // idea node
            const ix = colX(-1)
            const iy = ideaY()
            ctx!.beginPath()
            ctx!.arc(ix, iy, unit * 2.4, 0, Math.PI * 2)
            ctx!.fillStyle = rgba(ink, fadeAll)
            ctx!.fill()
            ctx!.beginPath()
            ctx!.arc(ix, iy, unit * 4.2, 0, Math.PI * 2)
            ctx!.strokeStyle = rgba(ink, 0.25 * fadeAll)
            ctx!.lineWidth = 1
            ctx!.stroke()

            let cap = 0
            for (let g = 0; g < G; g++) {
                const g0 = g * T_GEN
                const lt = t - g0
                if (lt < 0) break
                const gen = gens[g]
                const spawn = ease(lt / T_SPAWN)
                const screen = clamp01((lt - T_SPAWN) / T_SCREEN)
                const sell = clamp01((lt - T_SPAWN - T_SCREEN) / T_SELL)
                const judge = clamp01((lt - T_SPAWN - T_SCREEN - T_SELL) / T_JUDGE)
                const done = lt >= T_GEN
                if (lt < T_SPAWN) cap = 0
                else if (lt < T_SPAWN + T_SCREEN) cap = 1
                else if (lt < T_SPAWN + T_SCREEN + T_SELL) cap = 2
                else cap = 3
                const x = colX(g)

                for (let i = 0; i < N; i++) {
                    const p = gen.parents[i]
                    const px = p < 0 ? ix : colX(g - 1)
                    const py = p < 0 ? iy : rowY(p)
                    const y = rowY(i)
                    const isPicked = gen.picked.indexOf(i) !== -1
                    const isWinner = gen.winners.indexOf(i) !== -1
                    const isDead = gen.dead.indexOf(i) !== -1
                    const stagger = clamp01(spawn * 1.25 - (i / N) * 0.25)
                    if (stagger <= 0) continue

                    // branch line
                    let lineA = 0.16 * stagger
                    if (judge > 0 && !isWinner) lineA *= 1 - 0.75 * judge
                    if (isWinner && judge > 0) lineA = 0.16 + 0.3 * judge
                    const cx = px + (x - px) * 0.5
                    const ex = px + (x - px) * stagger
                    const ey = py + (y - py) * stagger
                    ctx!.beginPath()
                    ctx!.moveTo(px, py)
                    ctx!.bezierCurveTo(cx, py, cx, ey, ex, ey)
                    ctx!.strokeStyle = rgba(isWinner && judge > 0 ? sale : ink, lineA * fadeAll)
                    ctx!.lineWidth = isWinner && judge > 0 ? 1.4 : 1
                    ctx!.stroke()
                    if (stagger < 1) continue

                    // node
                    let r = unit * 1.1
                    let col = muted
                    let a = 0.9
                    if (screen > 0) {
                        // twin's opinion as a faint ring
                        const ring = unit * (1.2 + gen.score[i] * 2.6) * ease(screen)
                        ctx!.beginPath()
                        ctx!.arc(x, y, ring, 0, Math.PI * 2)
                        ctx!.strokeStyle = rgba(ink, (isPicked ? 0.35 : 0.1) * (1 - judge) * fadeAll)
                        ctx!.lineWidth = 1
                        ctx!.stroke()
                        if (isPicked) {
                            col = ink
                            r = unit * (1.1 + 0.7 * ease(screen))
                        } else {
                            a = 0.9 - 0.45 * screen
                        }
                    }
                    if (isPicked && sell > 0) {
                        // sales arrive one by one
                        const n = gen.sales[i]
                        for (let k = 0; k < n; k++) {
                            const at = (k + 1) / (n + 1)
                            const s = clamp01((sell - at * 0.85) / 0.15)
                            if (s <= 0) continue
                            if (s < 1) {
                                ctx!.beginPath()
                                ctx!.arc(x, y, r + unit * 5 * s, 0, Math.PI * 2)
                                ctx!.strokeStyle = rgba(sale, (1 - s) * 0.9 * fadeAll)
                                ctx!.lineWidth = 1.5
                                ctx!.stroke()
                            }
                            // tally dot
                            ctx!.beginPath()
                            ctx!.arc(x + unit * 3.2 + k * unit * 1.9, y, unit * 0.55, 0, Math.PI * 2)
                            ctx!.fillStyle = rgba(sale, (isDead ? 1 - judge : 1) * (judge > 0 && !isWinner ? 1 - 0.6 * judge : 1) * fadeAll)
                            ctx!.fill()
                        }
                    }
                    if (judge > 0) {
                        if (isWinner) {
                            col = sale
                            r = unit * (1.8 + 0.5 * Math.sin(Math.min(1, judge) * Math.PI))
                            ctx!.beginPath()
                            ctx!.arc(x, y, r + unit * 2.5, 0, Math.PI * 2)
                            ctx!.fillStyle = rgba(sale, 0.14 * fadeAll)
                            ctx!.fill()
                        } else if (isDead) {
                            col = death
                            a = 1 - 0.85 * clamp01((judge - 0.4) / 0.6)
                        } else if (isPicked) {
                            col = muted
                            a = 0.9 - 0.4 * judge
                        } else {
                            a = 0.45 - 0.25 * judge
                        }
                    }
                    if (done && !isWinner) a = Math.min(a, isDead ? 0.15 : 0.22)
                    ctx!.beginPath()
                    ctx!.arc(x, y, r, 0, Math.PI * 2)
                    ctx!.fillStyle = rgba(col, a * fadeAll)
                    ctx!.fill()
                    if (isDead && judge > 0.3) {
                        const k = unit * 1.6
                        const da = (1 - clamp01((judge - 0.5) / 0.5)) * fadeAll
                        ctx!.beginPath()
                        ctx!.moveTo(x - k, y - k)
                        ctx!.lineTo(x + k, y + k)
                        ctx!.moveTo(x + k, y - k)
                        ctx!.lineTo(x - k, y + k)
                        ctx!.strokeStyle = rgba(death, da)
                        ctx!.lineWidth = 1.4
                        ctx!.stroke()
                    }
                }
            }
            if (t >= G * T_GEN) {
                cap = 4
                // highlight the final pick
                const last = gens[G - 1]
                const best = last.winners.slice().sort((a, b) => last.sales[b] - last.sales[a])[0]
                const k = ease((t - G * T_GEN) / 0.8)
                const x = colX(G - 1)
                const y = rowY(best)
                ctx!.beginPath()
                ctx!.arc(x, y, unit * (3 + 3 * k), 0, Math.PI * 2)
                ctx!.strokeStyle = rgba(sale, 0.8 * k * fadeAll)
                ctx!.lineWidth = 1.5
                ctx!.stroke()
            }
            if (cap !== captionRef.current) {
                captionRef.current = cap
                startTransition(() => setCaption(cap))
            }
        }

        if (isStatic || reduce) {
            draw(G * T_GEN + 0.9)
            return
        }
        if (!inView) {
            draw(G * T_GEN + 0.9)
            return
        }

        let raf = 0
        let start = 0
        function loop(now: number) {
            if (!start) start = now
            const t = (((now - start) / 1000) * Math.max(0.2, speed)) % total
            draw(t)
            raf = requestAnimationFrame(loop)
        }
        raf = requestAnimationFrame(loop)
        let ro: ResizeObserver | null = null
        if (typeof ResizeObserver !== "undefined") {
            ro = new ResizeObserver(() => resize())
            ro.observe(wrap)
        }
        return () => {
            cancelAnimationFrame(raf)
            if (ro) ro.disconnect()
        }
    }, [isStatic, inView, inkColor, mutedColor, saleColor, deathColor, generations, speed, showCaption])

    const text = caption === 4 ? FINAL : CAPTIONS[caption] || CAPTIONS[0]

    return (
        <div
            ref={wrapRef}
            role="img"
            aria-label="An idea mutates into 24 versions. The best bets go on sale, losers die, winners breed the next generation."
            style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", ...props.style }}
        >
            <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, display: "block" }} />
            {showCaption && (
                <div
                    style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        bottom: 0,
                        textAlign: "center",
                        color: caption === 4 ? saleColor : inkColor,
                        fontSize: 13,
                        letterSpacing: "0.02em",
                        lineHeight: 1.4,
                        transition: "color 0.4s ease",
                        ...captionFont,
                    }}
                >
                    {text}
                </div>
            )}
        </div>
    )
}

addPropertyControls(EvolutionTree, {
    inkColor: { type: ControlType.Color, title: "Ink", defaultValue: "#EDEDE8" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#6B6B66" },
    saleColor: { type: ControlType.Color, title: "Sale", defaultValue: "#4ADE80" },
    deathColor: { type: ControlType.Color, title: "Death", defaultValue: "#F87171" },
    generations: { type: ControlType.Number, title: "Generations", defaultValue: 3, min: 1, max: 4, step: 1 },
    speed: { type: ControlType.Number, title: "Speed", defaultValue: 1, min: 0.25, max: 3, step: 0.05 },
    showCaption: { type: ControlType.Boolean, title: "Caption", defaultValue: true },
    captionFont: {
        type: ControlType.Font,
        title: "Caption Font",
        controls: "extended",
        defaultFontType: "monospace",
        defaultValue: { fontSize: "13px", letterSpacing: "0.02em", lineHeight: "1.4em", textAlign: "center" },
    },
})
