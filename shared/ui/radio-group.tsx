"use client";

import * as React from "react";
import { Radio, RadioGroup as RadioGroupPrimitive, RadioIndicator } from "@ui-sdk/react/radio";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/shared/lib/utils";

function RadioGroup({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive>) {
  return <RadioGroupPrimitive className={cn("grid w-full gap-2", className)} {...props} />;
}

const radioGroupItemVariants = cva(
  "group/radio-group-item peer relative flex shrink-0 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
  {
    variants: {
      variant: {
        default:
          "aspect-square size-4 rounded-full border border-input after:absolute after:-inset-x-3 after:-inset-y-2 dark:bg-input/30 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground dark:data-checked:bg-primary",
        swatch:
          "size-7 rounded-md border border-border transition-all after:absolute after:-inset-x-3 after:-inset-y-2 [&_[data-slot=radio-indicator]]:hidden data-checked:border-foreground data-checked:ring-2 data-checked:ring-primary/70 disabled:opacity-25 disabled:grayscale",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function RadioGroupItem({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof Radio> & VariantProps<typeof radioGroupItemVariants>) {
  return (
    <Radio className={cn(radioGroupItemVariants({ variant }), className)} {...props}>
      <RadioIndicator className="flex size-4 items-center justify-center">
        <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground" />
      </RadioIndicator>
    </Radio>
  );
}

export { RadioGroup, RadioGroupItem };
