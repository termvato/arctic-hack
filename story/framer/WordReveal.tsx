// @ts-nocheck
// WordReveal: a headline that rises word by word, with the last emphasised word underlined in lime.
import * as React from "react"
import { useEffect, useRef, useState } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"

const FONT_LINKS = [
    "https://api.fontshare.com/v2/css?f[]=boska@400,500,700,400i,500i,700i&f[]=general-sans@400,500,600&display=swap",
    "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap",
]

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 * @framerIntrinsicWidth 1000
 */
export default function WordReveal(props) {
    const { text, emphasis, ink, lime, fontSize, mobileFontSize, lineHeight, stagger, delay, trigger, underline, align } = props
    const ref = useRef(null)
    const onCanvas = RenderTarget.current() === RenderTarget.canvas
    const [shown, setShown] = useState(onCanvas)
    const [reduce, setReduce] = useState(false)
    useEffect(() => {
        FONT_LINKS.forEach((href) => {
            if (document.querySelector(`link[href="${href}"]`)) return
            const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l)
        })
        const r = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        setReduce(r)
        if (onCanvas || r) { setShown(true); return }
        if (trigger === "load") { const id = setTimeout(() => setShown(true), 60); return () => clearTimeout(id) }
        const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { setShown(true); io.disconnect() } }, { threshold: 0.3 })
        if (ref.current) io.observe(ref.current)
        return () => io.disconnect()
    }, [trigger])
    const plain = text.split(/\s+/).filter(Boolean).map((w) => ({ w, em: false }))
    const ems = emphasis.split(/\s+/).filter(Boolean).map((w) => ({ w, em: true }))
    const words = [...plain, ...ems]
    const ease = "cubic-bezier(.16,1,.3,1)"
    const size = `clamp(${mobileFontSize}px, ${(fontSize / 1440) * 100}vw, ${fontSize}px)`
    return (
        <h1 ref={ref} style={{ ...props.style, margin: 0, color: ink, fontFamily: '"Boska", "Iowan Old Style", Georgia, serif', fontWeight: 400, fontSize: size, lineHeight, letterSpacing: "-0.035em", textAlign: align }}>
            {words.map((o, i) => {
                const last = o.em && i === words.length - 1
                const d = reduce ? 0 : delay + i * stagger
                return (
                    <React.Fragment key={i}>
                        <span style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", padding: "0 .02em .12em", marginBottom: "-.12em" }}>
                            <span style={{
                                display: "inline-block", fontStyle: o.em ? "italic" : "normal",
                                transform: shown ? "none" : "translateY(105%) rotate(4deg)", opacity: shown ? 1 : 0, filter: shown ? "none" : "blur(8px)",
                                transition: reduce ? "none" : `transform 1.2s ${ease} ${d}s, opacity 1.2s ${ease} ${d}s, filter 1.2s ${ease} ${d}s, background-size 1s ${ease} ${d + 0.6}s`,
                                background: last && underline ? `linear-gradient(transparent 62%, ${lime} 62%, ${lime} 90%, transparent 90%) no-repeat` : "none",
                                backgroundSize: shown ? "100% 100%" : "0 100%",
                            }}>{o.w}</span>
                        </span>
                        {i < words.length - 1 ? " " : ""}
                    </React.Fragment>
                )
            })}
        </h1>
    )
}

WordReveal.defaultProps = {
    text: "Don't guess what to launch.", emphasis: "Evolve it.",
    ink: "#0E0E0C", lime: "#C6FF3D", fontSize: 176, mobileFontSize: 54, lineHeight: 0.9,
    stagger: 0.11, delay: 0.25, trigger: "load", underline: true, align: "left",
}

addPropertyControls(WordReveal, {
    text: { type: ControlType.String, title: "Text", displayTextArea: true },
    emphasis: { type: ControlType.String, title: "Italic end" },
    ink: { type: ControlType.Color, title: "Ink" },
    lime: { type: ControlType.Color, title: "Lime" },
    fontSize: { type: ControlType.Number, title: "Size (desktop)", min: 24, max: 300 },
    mobileFontSize: { type: ControlType.Number, title: "Size (min)", min: 16, max: 160 },
    lineHeight: { type: ControlType.Number, title: "Line height", min: 0.7, max: 1.6, step: 0.01 },
    stagger: { type: ControlType.Number, title: "Stagger (s)", min: 0, max: 0.5, step: 0.01 },
    delay: { type: ControlType.Number, title: "Delay (s)", min: 0, max: 3, step: 0.05 },
    trigger: { type: ControlType.Enum, title: "Start", options: ["load", "inView"], optionTitles: ["On load", "In view"] },
    underline: { type: ControlType.Boolean, title: "Lime underline" },
    align: { type: ControlType.Enum, title: "Align", options: ["left", "center", "right"] },
})
