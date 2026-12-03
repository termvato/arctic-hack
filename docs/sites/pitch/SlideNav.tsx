/* eslint-disable */
// @ts-nocheck: Framer code component (runs inside Framer, which provides "framer" and "framer-motion")
import { useEffect, useRef, useState, startTransition, type CSSProperties } from "react"
import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"

interface SlideNavProps {
    sectionIds: string
    sectionNames: string
    offset: number
    inkColor: string
    mutedColor: string
    accentColor: string
    background: string
    labelFont: CSSProperties
    style?: CSSProperties
}

/**
 * Slide Nav: arrow keys, Page Up/Down and Space move between page sections like slides.
 *
 * @framerIntrinsicWidth 300
 * @framerIntrinsicHeight 48
 *
 * @framerSupportedLayoutWidth auto
 * @framerSupportedLayoutHeight auto
 */
export default function SlideNav(props: SlideNavProps) {
    const {
        sectionIds = "top,s-graph,s-problem,s-idea,s-how,s-twin,s-case,s-proof,s-vision",
        sectionNames = "Primordial,Evolution,The problem,The idea,How it works,Why it works,First case,Proof,The vision",
        offset = 72,
        inkColor = "#EDEDE8",
        mutedColor = "#8B8B86",
        accentColor = "#4ADE80",
        background = "rgba(18, 18, 20, 0.82)",
        labelFont,
    } = props
    const isStatic = useIsStaticRenderer()
    const ids = sectionIds.split(",").map((s) => s.trim()).filter(Boolean)
    const names = sectionNames.split(",").map((s) => s.trim())
    const [index, setIndex] = useState(0)
    const indexRef = useRef(0)

    function targets(): HTMLElement[] {
        if (typeof document === "undefined") return []
        return ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el)
    }

    // Scroll position that shows a slide: the first one at the very top, the rest centred in the space under the
    // sticky header and above this bar (aligned to the top with a small margin when taller than the screen).
    function desiredTop(el: HTMLElement, i: number): number {
        if (i === 0) return 0
        const r = el.getBoundingClientRect()
        const avail = window.innerHeight - offset - 84 // keep clear of this bar at the bottom
        const free = avail - r.height
        const lead = free > 0 ? free / 2 : 16
        return Math.max(0, r.top + window.scrollY - offset - lead)
    }

    function currentIndex(): number {
        const els = targets()
        if (!els.length || typeof window === "undefined") return 0
        let best = 0
        let bestD = Infinity
        els.forEach((el, i) => {
            const d = Math.abs(desiredTop(el, i) - window.scrollY)
            if (d < bestD) {
                bestD = d
                best = i
            }
        })
        return best
    }

    function step(dir: number) {
        const els = targets()
        if (!els.length || typeof window === "undefined") return
        const y = window.scrollY
        const tops = els.map((el, i) => desiredTop(el, i))
        let k = -1
        if (dir > 0) k = tops.findIndex((t) => t > y + 8)
        else for (let i = tops.length - 1; i >= 0; i--) if (tops[i] < y - 8) { k = i; break }
        if (k < 0) return
        window.scrollTo({ top: tops[k], behavior: "smooth" })
        indexRef.current = k
        startTransition(() => setIndex(k))
    }

    useEffect(() => {
        if (isStatic || typeof window === "undefined") return
        let ticking = false
        function onScroll() {
            if (ticking) return
            ticking = true
            requestAnimationFrame(() => {
                ticking = false
                const i = currentIndex()
                if (i !== indexRef.current) {
                    indexRef.current = i
                    startTransition(() => setIndex(i))
                }
            })
        }
        function onKey(e: KeyboardEvent) {
            const t = e.target as HTMLElement | null
            if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return
            if (e.metaKey || e.ctrlKey || e.altKey) return
            const next = e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)
            const prev = e.key === "ArrowLeft" || e.key === "PageUp" || (e.key === " " && e.shiftKey)
            if (!next && !prev) return
            e.preventDefault()
            step(next ? 1 : -1)
        }
        window.addEventListener("scroll", onScroll, { passive: true })
        window.addEventListener("keydown", onKey)
        onScroll()
        return () => {
            window.removeEventListener("scroll", onScroll)
            window.removeEventListener("keydown", onKey)
        }
    }, [isStatic, sectionIds, offset])

    const total = Math.max(1, ids.length)
    const pad = (n: number) => (n < 10 ? "0" + n : String(n))
    const btn: CSSProperties = {
        width: 36,
        height: 36,
        borderRadius: 999,
        border: "1px solid rgba(255,255,255,0.12)",
        background: "transparent",
        color: inkColor,
        fontSize: 16,
        lineHeight: "34px",
        cursor: "pointer",
        padding: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
    }

    return (
        <nav
            aria-label="Slides"
            style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "6px 6px 6px 16px",
                borderRadius: 999,
                background,
                border: "1px solid rgba(255,255,255,0.1)",
                backdropFilter: "blur(14px)",
                WebkitBackdropFilter: "blur(14px)",
                boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
                width: "max-content",
                ...props.style,
            }}
        >
            <span
                style={{
                    color: mutedColor,
                    fontSize: 12,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    whiteSpace: "nowrap",
                    minWidth: 170,
                    ...labelFont,
                }}
                aria-live="polite"
            >
                <span style={{ color: accentColor, fontVariantNumeric: "tabular-nums" }}>{pad(index + 1)}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}> / {pad(total)}</span>
                <span style={{ color: inkColor }}>{"  ·  " + (names[index] || "")}</span>
            </span>
            <button type="button" aria-label="Previous slide" style={{ ...btn, opacity: index === 0 ? 0.35 : 1 }} onClick={() => step(-1)}>
                ←
            </button>
            <button type="button" aria-label="Next slide" style={{ ...btn, background: inkColor, color: "#0A0A0B", border: "none", opacity: index === total - 1 ? 0.35 : 1 }} onClick={() => step(1)}>
                →
            </button>
        </nav>
    )
}

addPropertyControls(SlideNav, {
    sectionIds: { type: ControlType.String, title: "Section IDs", defaultValue: "top,s-graph,s-problem,s-idea,s-how,s-twin,s-case,s-proof,s-vision" },
    sectionNames: { type: ControlType.String, title: "Names", defaultValue: "Primordial,Evolution,The problem,The idea,How it works,Why it works,First case,Proof,The vision" },
    offset: { type: ControlType.Number, title: "Top Offset", defaultValue: 72, min: 0, max: 200, step: 1 },
    inkColor: { type: ControlType.Color, title: "Ink", defaultValue: "#EDEDE8" },
    mutedColor: { type: ControlType.Color, title: "Muted", defaultValue: "#8B8B86" },
    accentColor: { type: ControlType.Color, title: "Accent", defaultValue: "#4ADE80" },
    background: { type: ControlType.Color, title: "Background", defaultValue: "rgba(18, 18, 20, 0.82)" },
    labelFont: {
        type: ControlType.Font,
        title: "Label Font",
        controls: "extended",
        defaultFontType: "monospace",
        defaultValue: { fontSize: "12px", letterSpacing: "0.08em", lineHeight: "1em" },
    },
})
