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
    style?: CSSProperties
}

const N = 24
const PICK = 5
// phase lengths in seconds (round 1 is slowed down by FIRST, later rounds sped up by LATER)
const T_SPAWN = 1.4
const T_SCREEN = 1.3
const T_SELL = 2.2
const T_JUDGE = 1.4
const T_GEN = T_SPAWN + T_SCREEN + T_SELL + T_JUDGE
const FIRST = 2.1
const LATER = 0.8
const T_HOLD = 4.5
const T_FADE = 0.8

const STEPS = ["Mutate", "Pick the best bets", "Sell for real", "Survivors breed"]
const SENTENCES = [
    "Your idea becomes 24 versions. Each one changes the price, the audience, the format or the pitch.",
    "The market twin predicts which versions would sell. Bigger ring, better bet. The 5 best go live.",
    "The best bets go on sale with a real checkout. Every green dot is a sale.",
    "Versions that don’t sell die. The 2 best sellers become the parents of the next round.",
]
const FINAL = "After 3 rounds you know which version to launch, for whom, and at what price."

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
    parents: number[]
    score: number[]
    picked: number[]
    sales: number[]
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

const SANS = 'Geist, "Geist Placeholder", Inter, system-ui, sans-serif'
const MONO = '"Geist Mono", "Geist Mono Placeholder", ui-monospace, SFMono-Regular, Menlo, monospace'

/**
 * Evolution Tree: a step by step animation of one idea evolving over 3 rounds.
 *
 * @framerIntrinsicWidth 1000
 * @framerIntrinsicHeight 560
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
    } = props
    const isStatic = useIsStaticRenderer()
    const wrapRef = useRef<HTMLDivElement>(null)
    const stageRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const inView = useInView(wrapRef, { amount: 0.6 }) // starts from step 1 each time the slide is mostly on screen
    // status = { round, step } ; step 0..3, or 4 when finished
    const [status, setStatus] = useState({ round: 0, step: 0 })
    const statusRef = useRef({ round: 0, step: 0 })
    const jumpRef = useRef<number | null>(null)

    const G = Math.max(1, Math.min(4, Math.round(generations)))

    useEffect(() => {
        const canvas = canvasRef.current
        const stage = stageRef.current
        if (!canvas || !stage) return
        const ctx = canvas.getContext("2d")
        if (!ctx) return
        const gens = buildGens(G)
        const ink = toRgb(inkColor, [237, 237, 232])
        const muted = toRgb(mutedColor, [107, 107, 102])
        const sale = toRgb(saleColor, [74, 222, 128])
        const death = toRgb(deathColor, [248, 113, 113])
        const reduce =
            typeof window !== "undefined" &&
            window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches

        const factor = (g: number) => (g === 0 ? FIRST : LATER)
        const starts: number[] = []
        let acc = 0
        for (let g = 0; g < G; g++) {
            starts.push(acc)
            acc += T_GEN * factor(g)
        }
        const endGens = acc
        const total = endGens + T_HOLD + T_FADE

        let w = 0
        let h = 0
        function resize() {
            const rect = stage!.getBoundingClientRect()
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
            const left = Math.max(w * 0.08, 36) // room for the "Your idea" label
            const right = w * 0.9
            return left + ((g + 1) / G) * (right - left)
        }
        function rowY(i: number) {
            const top = 34
            const bottom = h - 14
            return top + (i / (N - 1)) * (bottom - top)
        }
        const ideaY = () => (rowY(0) + rowY(N - 1)) / 2

        function text(s: string, x: number, y: number, color: string, size: number, align: CanvasTextAlign, mono = true) {
            ctx!.font = `${mono ? 500 : 500} ${size}px ${mono ? MONO : SANS}`
            ctx!.textAlign = align
            ctx!.textBaseline = "middle"
            ctx!.fillStyle = color
            ctx!.fillText(s, x, y)
        }

        function draw(t: number) {
            ctx!.clearRect(0, 0, w, h)
            const unit = Math.max(2.2, Math.min(w, h) / 105)
            const small = w < 520
            const fadeAll = t > endGens + T_HOLD ? 1 - clamp01((t - endGens - T_HOLD) / T_FADE) : 1

            // idea node + label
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
            text("Your idea", ix, iy + unit * 8, rgba(ink, 0.85 * fadeAll), small ? 10 : 12, "center")

            let round = 0
            let step = 0
            for (let g = 0; g < G; g++) {
                const f = factor(g)
                const lt = (t - starts[g]) / f
                if (lt < 0) break
                const gen = gens[g]
                const spawn = ease(lt / T_SPAWN)
                const screen = clamp01((lt - T_SPAWN) / T_SCREEN)
                const sell = clamp01((lt - T_SPAWN - T_SCREEN) / T_SELL)
                const judge = clamp01((lt - T_SPAWN - T_SCREEN - T_SELL) / T_JUDGE)
                const done = lt >= T_GEN
                round = g
                if (lt < T_SPAWN) step = 0
                else if (lt < T_SPAWN + T_SCREEN) step = 1
                else if (lt < T_SPAWN + T_SCREEN + T_SELL) step = 2
                else step = 3
                const x = colX(g)

                // column header
                text(
                    small ? `Round ${g + 1}` : `Round ${g + 1} · 24 versions`,
                    x,
                    12,
                    rgba(g === round && !done ? ink : muted, (0.4 + 0.6 * spawn) * fadeAll),
                    small ? 10 : 12,
                    "center"
                )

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

                    let lineA = 0.18 * stagger
                    if (judge > 0 && !isWinner) lineA *= 1 - 0.75 * judge
                    if (isWinner && judge > 0) lineA = 0.18 + 0.35 * judge
                    const cx = px + (x - px) * 0.5
                    const ex = px + (x - px) * stagger
                    const ey = py + (y - py) * stagger
                    ctx!.beginPath()
                    ctx!.moveTo(px, py)
                    ctx!.bezierCurveTo(cx, py, cx, ey, ex, ey)
                    ctx!.strokeStyle = rgba(isWinner && judge > 0 ? sale : ink, lineA * fadeAll)
                    ctx!.lineWidth = isWinner && judge > 0 ? 1.5 : 1
                    ctx!.stroke()
                    if (stagger < 1) continue

                    let r = unit * 1.1
                    let col = muted
                    let a = 0.95
                    if (screen > 0) {
                        const ring = unit * (1.2 + gen.score[i] * 2.8) * ease(screen)
                        ctx!.beginPath()
                        ctx!.arc(x, y, ring, 0, Math.PI * 2)
                        ctx!.strokeStyle = rgba(ink, (isPicked ? 0.5 : 0.14) * (1 - judge) * fadeAll)
                        ctx!.lineWidth = 1
                        ctx!.stroke()
                        if (isPicked) {
                            col = ink
                            r = unit * (1.1 + 0.8 * ease(screen))
                        } else {
                            a = 0.95 - 0.5 * screen
                        }
                    }
                    if (isPicked && sell > 0) {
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
                            ctx!.beginPath()
                            ctx!.arc(x + unit * 3.4 + k * unit * 2, y, unit * 0.65, 0, Math.PI * 2)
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
                        ctx!.lineWidth = 1.5
                        ctx!.stroke()
                    }
                }
            }
            if (t >= endGens) {
                step = 4
                round = G - 1
                const last = gens[G - 1]
                const best = last.winners.slice().sort((a, b) => last.sales[b] - last.sales[a])[0]
                const k = ease((t - endGens) / 0.8)
                const x = colX(G - 1)
                const y = rowY(best)
                ctx!.beginPath()
                ctx!.arc(x, y, unit * (3 + 3 * k), 0, Math.PI * 2)
                ctx!.strokeStyle = rgba(sale, 0.85 * k * fadeAll)
                ctx!.lineWidth = 1.6
                ctx!.stroke()
                text("Launch this", x - unit * 7.5, y, rgba(sale, k * fadeAll), small ? 11 : 13, "right", false)
            }
            const cur = statusRef.current
            if (cur.round !== round || cur.step !== step) {
                const next = { round, step }
                statusRef.current = next
                startTransition(() => setStatus(next))
            }
        }

        if (isStatic || reduce || !inView) {
            draw(endGens + 1.2)
            return
        }

        let raf = 0
        let clock = 0
        let last = 0
        function loop(now: number) {
            const dt = last ? Math.min(0.05, (now - last) / 1000) * Math.max(0.2, speed) : 0
            last = now
            if (jumpRef.current !== null) {
                clock = jumpRef.current
                jumpRef.current = null
            } else clock = (clock + dt) % total
            draw(clock)
            raf = requestAnimationFrame(loop)
        }
        raf = requestAnimationFrame(loop)
        let ro: ResizeObserver | null = null
        if (typeof ResizeObserver !== "undefined") {
            ro = new ResizeObserver(() => resize())
            ro.observe(stage)
        }
        return () => {
            cancelAnimationFrame(raf)
            if (ro) ro.disconnect()
        }
    }, [isStatic, inView, inkColor, mutedColor, saleColor, deathColor, G, speed])

    // clicking a step replays it in round 1
    function jumpTo(step: number) {
        const offsets = [0, T_SPAWN, T_SPAWN + T_SCREEN, T_SPAWN + T_SCREEN + T_SELL]
        jumpRef.current = offsets[step] * FIRST
    }

    const finished = status.step === 4
    const sentence = finished
        ? FINAL
        : status.round === 0
          ? SENTENCES[status.step]
          : `Round ${status.round + 1}: the winners’ children go through the same 4 steps. ${status.step === 3 ? "Losers die, the best sellers breed." : ""}`

    const chip = (active: boolean, doneStep: boolean): CSSProperties => ({
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "7px 12px 7px 8px",
        borderRadius: 999,
        border: `1px solid ${active ? saleColor : "rgba(255,255,255,0.1)"}`,
        background: active ? "rgba(74, 222, 128, 0.1)" : "transparent",
        color: active ? inkColor : doneStep ? inkColor : mutedColor,
        fontFamily: MONO,
        fontSize: 12,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        cursor: "pointer",
        whiteSpace: "nowrap",
        transition: "all 0.35s ease",
    })
    const num = (active: boolean, doneStep: boolean): CSSProperties => ({
        width: 20,
        height: 20,
        borderRadius: 999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 11,
        background: active ? saleColor : doneStep ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.06)",
        color: active ? "#0A0A0B" : inkColor,
        transition: "all 0.35s ease",
    })

    return (
        <div
            ref={wrapRef}
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                gap: 16,
                overflow: "hidden",
                ...props.style,
            }}
        >
            <div role="tablist" aria-label="Steps" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                {STEPS.map((s, i) => {
                    const active = !finished && status.step === i
                    const doneStep = finished || status.step > i || status.round > 0
                    return (
                        <button
                            key={s}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => jumpTo(i)}
                            style={chip(active, doneStep)}
                        >
                            <span style={num(active, doneStep)}>{i + 1}</span>
                            {s}
                        </button>
                    )
                })}
                <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 12, letterSpacing: "0.06em", textTransform: "uppercase", color: finished ? saleColor : mutedColor }}>
                    {finished ? "Answer" : `Round ${status.round + 1} of ${G}`}
                </span>
            </div>
            <div
                ref={stageRef}
                role="img"
                aria-label="An idea becomes 24 versions. The best bets go on sale, versions that don't sell die, the best sellers breed the next round."
                style={{ position: "relative", flex: 1, minHeight: 0 }}
            >
                <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, display: "block" }} />
            </div>
            {showCaption && (
                <div
                    aria-live="polite"
                    style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        minHeight: 48,
                    }}
                >
                    <div
                        style={{
                            flex: "1 1 360px",
                            color: finished ? saleColor : inkColor,
                            fontFamily: SANS,
                            fontSize: 19,
                            lineHeight: 1.4,
                            letterSpacing: "-0.005em",
                            transition: "color 0.4s ease",
                        }}
                    >
                        {sentence}
                    </div>
                    <div style={{ display: "flex", gap: 14, fontFamily: MONO, fontSize: 11, letterSpacing: "0.05em", textTransform: "uppercase", color: mutedColor, flexWrap: "wrap" }}>
                        <Key color={inkColor} label="On sale" />
                        <Key color={saleColor} label="Sale / winner" />
                        <Key color={deathColor} label="Died" />
                    </div>
                </div>
            )}
        </div>
    )
}

function Key(props: { color: string; label: string }) {
    return (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: props.color, display: "inline-block" }} />
            {props.label}
        </span>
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
})
