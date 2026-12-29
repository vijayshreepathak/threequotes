"use client";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** People who ask their device for less motion get none of the movement, everywhere in the app. */
export const MotionSettings = ({ children }: { children: ReactNode }) => <MotionConfig reducedMotion="user">{children}</MotionConfig>;
