// One motion language for the whole dashboard (Apple "Designing Fluid Interfaces"):
// critically damped by default (no overshoot), a little bounce only for a sale, which is an event, not a layout move.
import type { Transition } from "motion/react";

export const SPRING: Transition = { type: "spring", bounce: 0, duration: 0.45 };
export const POP: Transition = { type: "spring", bounce: 0.35, duration: 0.5 };
