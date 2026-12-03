// @ts-nocheck
// CountUp: a number that counts up when it scrolls into view. Optional second number for "A vs B".
import * as React from "react"
import { useEffect, useRef, useState } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"

const FONT_LINKS = [
    "https://api.fontshare.com/v2/css?f[]=boska@400,500,700,400i,500i,700i&f[]=general-sans@400,500,600&display=swap",
    "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap",
]
const fmt = (v, dec, sep) => {
    const s = v.toFixed(dec)
    if (!sep) return s
    const [a, b] = s.split(".")
    return a.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (b ? "." + b : "")
}

/**
 * @framerSupportedLayoutWidth auto
 * @framerSupportedLayoutHeight auto
 */
export default function CountUp(props) {
    const { value, compare, showCompare, prefix, suffix, vsText, decimals, separator, duration, ink, dim, fontSize, mobileFontSize, label, labelColor } = props
    const ref = useRef(null)
    const onCanvas = RenderTarget.current() === RenderTarget.canvas
    const [k, setK] = useState(onCanvas ? 1 : 0)
    useEffect(() => {
        FONT_LINKS.forEach((href) => {
            if (document.querySelector(`link[href="${href}"]`)) return
            const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l)
        })
        if (onCanvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setK(1); return }
        let raf = 0
        const io = new IntersectionObserver((es) => {
            if (!es[0].isIntersecting) return
            io.disconnect()
            let t0 = 0
            const tick = (now) => { if (!t0) t0 = now; const x = Math.min(1, (now - t0) / (duration * 1000)); setK(1 - Math.pow(1 - x, 4)); if (x < 1) raf = requestAnimationFrame(tick) }
            raf = requestAnimationFrame(tick)
        }, { threshold: 0.4 })
        if (ref.current) io.observe(ref.current)
        return () => { io.disconnect(); if (raf) cancelAnimationFrame(raf) }
    }, [value, compare, duration])
    const size = `clamp(${mobileFontSize}px, ${(fontSize / 1440) * 100}vw, ${fontSize}px)`
    const num = { fontFamily: '"Boska", Georgia, serif', fontWeight: 400, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }
    return (
        <div ref={ref} style={{ ...props.style, color: ink }}>
            <div style={{ ...num, fontSize: size, lineHeight: 0.9, whiteSpace: "nowrap" }}>
                <span>{prefix}{fmt(value * k, decimals, separator)}{suffix}</span>
                {showCompare && (<>
                    <span style={{ fontStyle: "italic", fontSize: "0.42em", margin: "0 0.25em", verticalAlign: "0.35em" }}>{vsText}</span>
                    <span style={{ color: dim }}>{prefix}{fmt(compare * k, decimals, separator)}{suffix}</span>
                </>)}
            </div>
            {label && <p style={{ margin: "16px 0 0", maxWidth: 560, color: labelColor, fontFamily: '"General Sans", system-ui, sans-serif', fontSize: 17, lineHeight: 1.45 }}>{label}</p>}
        </div>
    )
}

CountUp.defaultProps = {
    value: 1222, compare: 1026, showCompare: true, prefix: "$", suffix: "", vsText: "vs", decimals: 0, separator: true, duration: 1.8,
    ink: "#0E0E0C", dim: "rgba(14,14,12,0.38)", fontSize: 150, mobileFontSize: 56,
    label: "Revenue from the same 2,000 visits: Primordial vs an A/B test tuned in hindsight.", labelColor: "#0E0E0C",
}

addPropertyControls(CountUp, {
    value: { type: ControlType.Number, title: "Value", displayStepper: true },
    showCompare: { type: ControlType.Boolean, title: "Show vs" },
    compare: { type: ControlType.Number, title: "Compare", hidden: (p) => !p.showCompare },
    vsText: { type: ControlType.String, title: "Vs text", hidden: (p) => !p.showCompare },
    prefix: { type: ControlType.String, title: "Prefix" },
    suffix: { type: ControlType.String, title: "Suffix" },
    decimals: { type: ControlType.Number, title: "Decimals", min: 0, max: 3, step: 1 },
    separator: { type: ControlType.Boolean, title: "1,000 separator" },
    duration: { type: ControlType.Number, title: "Duration (s)", min: 0.2, max: 6, step: 0.1 },
    fontSize: { type: ControlType.Number, title: "Size (desktop)", min: 20, max: 300 },
    mobileFontSize: { type: ControlType.Number, title: "Size (min)", min: 16, max: 160 },
    ink: { type: ControlType.Color, title: "Ink" },
    dim: { type: ControlType.Color, title: "Compare colour" },
    label: { type: ControlType.String, title: "Label", displayTextArea: true },
    labelColor: { type: ControlType.Color, title: "Label colour" },
})
