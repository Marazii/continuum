"use client";

import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils/cn";

type CardVariant = "default" | "interactive" | "highlighted";
type CardPadding = "sm" | "md" | "lg";

interface CardProps extends Omit<HTMLMotionProps<"div">, "ref"> {
  variant?: CardVariant;
  padding?: CardPadding;
  children: ReactNode;
}

const paddingClasses: Record<CardPadding, string> = {
  sm: "p-3",
  md: "p-5",
  lg: "p-7",
};

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ variant = "default", padding = "md", className, children, ...props }, ref) => {
    const isInteractive = variant === "interactive";
    const isHighlighted = variant === "highlighted";

    return (
      <motion.div
        ref={ref}
        initial={isInteractive ? "rest" : undefined}
        whileHover={
          isInteractive
            ? {
                y: -2,
                boxShadow:
                  "0 0 20px rgba(59, 130, 246, 0.12), 0 0 40px rgba(139, 92, 246, 0.06)",
              }
            : undefined
        }
        transition={{ duration: 0.2, ease: "easeOut" }}
        className={cn(
          "rounded-xl backdrop-blur-xl bg-white/[0.03] border border-white/[0.08]",
          "transition-colors duration-200",
          paddingClasses[padding],
          isInteractive && "cursor-pointer hover:border-white/[0.14] hover:bg-white/[0.05]",
          isHighlighted &&
            "border-accent-blue/30 shadow-[0_0_20px_rgba(59,130,246,0.12),0_0_40px_rgba(139,92,246,0.06)]",
          className,
        )}
        {...props}
      >
        {children}
      </motion.div>
    );
  },
);

Card.displayName = "Card";

/* Convenience alias */
export const GlassPanel = Card;
