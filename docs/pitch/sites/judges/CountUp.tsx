/* eslint-disable */
// @ts-nocheck: Framer code component (runs inside Framer, which provides "framer" and "framer-motion")
import { useEffect, useRef, useState, type CSSProperties } from "react"
import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"

interface CountUpProps {
    value: number
    decimals: number
    prefix: string
    suffix: string
    duration: number
    color: string
    fontFamily: string
    fontSize: string
    fontWeight: number
    letterSpacing: string
    replay: boolean
    style?: CSSProperties
}

function format(v: number, decimals: number) {
    return v.toFixed(decimals)
}

/**
 * Count Up
 *
 * A number that counts up the first time it scrolls into view.
 *
 * @framerIntrinsicWidth 220
 * @framerIntrinsicHeight 90
 *
 * @framerSupportedLayoutWidth auto
 * @framerSupportedLayoutHeight auto
 */
export default function CountUp(props: CountUpProps) {
    const {
        value = 2.2,
        decimals = 1,
        prefix = "",
        suffix = "",
        duration = 1.6,
        color = "#0E0E0C",
        fontFamily = "Boska, Georgia, serif",
        fontSize = "clamp(56px, 7vw, 108px)",
        fontWeight = 600,
        letterSpacing = "-0.04em",
        replay = false,
    } = props

    const ref = useRef<HTMLSpanElement>(null)
    const isStatic = useIsStaticRenderer()
    const [display, setDisplay] = useState(() => format(value, decimals))

    useEffect(() => {
        const node = ref.current
        if (!node) return

        if (isStatic) {
            setDisplay(format(value, decimals))
            return
        }

        const reduced =
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches

        if (reduced || typeof IntersectionObserver === "undefined") {
            setDisplay(format(value, decimals))
            return
        }

        let raf = 0
        let start = 0
        let running = false
        let done = false

        setDisplay(format(0, decimals))

        const step = (now: number) => {
            if (!start) start = now
            const t = Math.min(1, (now - start) / (duration * 1000))
            const eased = 1 - Math.pow(1 - t, 3)
            setDisplay(format(value * eased, decimals))
            if (t < 1) {
                raf = requestAnimationFrame(step)
            } else {
                running = false
                done = true
            }
        }

        const io = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting) {
                        if (!running && (!done || replay)) {
                            start = 0
                            running = true
                            cancelAnimationFrame(raf)
                            raf = requestAnimationFrame(step)
                        }
                        if (!replay) io.unobserve(node)
                    } else if (replay && !running) {
                        done = false
                        setDisplay(format(0, decimals))
                    }
                }
            },
            { threshold: 0.4 }
        )
        io.observe(node)

        return () => {
            cancelAnimationFrame(raf)
            io.disconnect()
        }
    }, [value, decimals, duration, replay, isStatic])

    return (
        <span
            ref={ref}
            style={{
                ...props.style,
                display: "inline-block",
                minWidth: "max-content",
                whiteSpace: "nowrap",
                color,
                fontVariantNumeric: "tabular-nums",
                fontFamily,
                fontSize,
                fontWeight,
                letterSpacing,
                lineHeight: 0.9,
            }}
        >
            {prefix}
            {display}
            {suffix}
        </span>
    )
}

addPropertyControls(CountUp, {
    value: {
        type: ControlType.Number,
        title: "Value",
        defaultValue: 2.2,
        min: 0,
        max: 100000,
        step: 0.1,
        displayStepper: true,
    },
    decimals: {
        type: ControlType.Number,
        title: "Decimals",
        defaultValue: 1,
        min: 0,
        max: 3,
        step: 1,
        displayStepper: true,
    },
    prefix: {
        type: ControlType.String,
        title: "Prefix",
        defaultValue: "",
    },
    suffix: {
        type: ControlType.String,
        title: "Suffix",
        defaultValue: "",
    },
    duration: {
        type: ControlType.Number,
        title: "Duration",
        defaultValue: 1.6,
        min: 0.2,
        max: 5,
        step: 0.1,
        unit: "s",
    },
    color: {
        type: ControlType.Color,
        title: "Color",
        defaultValue: "#0E0E0C",
    },
    replay: {
        type: ControlType.Boolean,
        title: "Replay",
        defaultValue: false,
    },
    fontFamily: {
        type: ControlType.String,
        title: "Family",
        defaultValue: "Boska, Georgia, serif",
    },
    fontSize: {
        type: ControlType.String,
        title: "Size",
        defaultValue: "clamp(56px, 7vw, 108px)",
    },
    fontWeight: {
        type: ControlType.Number,
        title: "Weight",
        defaultValue: 600,
        min: 100,
        max: 900,
        step: 100,
        displayStepper: true,
    },
    letterSpacing: {
        type: ControlType.String,
        title: "Tracking",
        defaultValue: "-0.04em",
    },
})
