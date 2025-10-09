import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/80",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive: "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
        outline: "text-foreground",
        pending: "border-transparent bg-amber-500/20 text-amber-600 dark:text-amber-200",
        approved: "border-transparent bg-emerald-500/20 text-emerald-600 dark:text-emerald-200",
        rejected: "border-transparent bg-rose-500/20 text-rose-600 dark:text-rose-200",
        waiting: "border-transparent bg-blue-500/20 text-blue-600 dark:text-blue-200",
        current: "border-transparent bg-purple-500/20 text-purple-600 dark:text-purple-200",
        done: "border-transparent bg-muted text-muted-foreground",
        "no-show": "border-transparent bg-destructive/20 text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type BaseBadgeProps = React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof badgeVariants>;

type ExtendedBadgeVariants =
  | "pending"
  | "approved"
  | "rejected"
  | "waiting"
  | "current"
  | "done"
  | "no-show";

export interface BadgeProps extends Omit<BaseBadgeProps, "variant"> {
  variant?: ExtendedBadgeVariants | BaseBadgeProps["variant"];
  children?: React.ReactNode;
}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
