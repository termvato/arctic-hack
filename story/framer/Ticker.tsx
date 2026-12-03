// @ts-nocheck
// Ticker: a slow, endless row of words, separated by small lime cells.
import * as React from "react"
import { useEffect, useState } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"

const FONT_LINKS = ["https://api.fontshare.com/v2/css?f[]=boska@400,500,700,400i,500i,700i&display=swap"]

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 * @framerIntrinsicWidth 1200
 */
export default function Ticker(props) {
    const { items, seconds, color, accent, background, fontSize, mobileFontSize, italicEvery, reverse, copies } = props
    const [reduce, setReduce] = useState(false)
    useEffect(() => {
        FONT_LINKS.forEach((href) => {
            if (document.querySelector(`link[href="${href}"]`)) return
            const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l)
        })
        setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    }, [])
    const still = reduce || RenderTarget.current() === RenderTarget.canvas
    const id = "tk" + Math.abs(items.join("").split("").reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7))
    const size = `clamp(${mobileFontSize}px, ${(fontSize / 1440) * 100}vw, ${fontSize}px)`
    const row = (key) => (
        <div key={key} style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
            {items.map((w, i) => (
                <React.Fragment key={i}>
                    <span style={{ fontStyle: italicEvery > 0 && i % italicEvery === italicEvery - 1 ? "italic" : "normal", padding: "0 0.4em" }}>{w}</span>
                    <span aria-hidden="true" style={{ width: "0.28em", height: "0.28em", borderRadius: "50%", background: accent, boxShadow: `0 0 18px ${accent}`, flexShrink: 0 }} />
                </React.Fragment>
            ))}
        </div>
    )
    return (
        <div aria-label={items.join(", ")} style={{ ...props.style, width: "100%", overflow: "hidden", background, color, fontFamily: '"Boska", Georgia, serif', fontWeight: 400, fontSize: size, lineHeight: 1.15, letterSpacing: "-0.02em", padding: "0.15em 0" }}>
            <style>{`@keyframes ${id}{from{transform:translate3d(0,0,0)}to{transform:translate3d(-${100 / copies}%,0,0)}}`}</style>
            <div aria-hidden="true" style={{ display: "flex", width: still && reduce ? "100%" : "max-content", animation: still ? "none" : `${id} ${seconds}s linear infinite`, animationDirection: reverse ? "reverse" : "normal", flexWrap: still && reduce ? "wrap" : "nowrap" }}>
                {Array.from({ length: still && reduce ? 1 : copies }, (_, i) => row(i))}
            </div>
        </div>
    )
}

Ticker.defaultProps = {
    items: ["checklists", "templates", "datasets", "hardware", "robots", "companies"],
    seconds: 60, color: "#F3F1EA", accent: "#C6FF3D", background: "rgba(0,0,0,0)",
    fontSize: 120, mobileFontSize: 48, italicEvery: 2, reverse: false, copies: 3,
}

addPropertyControls(Ticker, {
    items: { type: ControlType.Array, title: "Words", control: { type: ControlType.String } },
    seconds: { type: ControlType.Number, title: "Loop (s)", min: 5, max: 240, step: 5 },
    copies: { type: ControlType.Number, title: "Copies", min: 2, max: 6, step: 1 },
    italicEvery: { type: ControlType.Number, title: "Italic every", min: 0, max: 6, step: 1 },
    reverse: { type: ControlType.Boolean, title: "Reverse" },
    fontSize: { type: ControlType.Number, title: "Size (desktop)", min: 16, max: 300 },
    mobileFontSize: { type: ControlType.Number, title: "Size (min)", min: 12, max: 160 },
    color: { type: ControlType.Color, title: "Text" },
    accent: { type: ControlType.Color, title: "Accent" },
    background: { type: ControlType.Color, title: "Background" },
})
