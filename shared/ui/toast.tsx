"use client";

import * as React from "react";
import * as ToastPrimitive from "@ui-sdk/react/toast";
import { cn } from "@/shared/lib/utils";

import { Button } from "@/shared/ui/button";
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";

import { toast } from "@/shared/ui/toast-queue";

function ToastRegion({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.ToastRegion>) {
  return (
    <ToastPrimitive.ToastRegion
      className={cn(
        "pointer-events-none fixed inset-x-4 top-4 bottom-auto m-0 mx-auto w-auto max-w-[356px] translate-x-0 overflow-visible border-0 bg-transparent p-0 outline-none sm:top-6",
        className,
      )}
      {...props}
    />
  );
}

function Toast({ className, ...props }: React.ComponentProps<typeof ToastPrimitive.Toast>) {
  return (
    <ToastPrimitive.Toast
      className={cn(
        "group/toast pointer-events-auto absolute inset-x-0 top-0 z-[calc(1000-var(--toast-index))] h-(--toast-front-height) origin-top rounded-lg border bg-popover text-popover-foreground shadow-sm outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        "data-[type=success]:border-primary/25 data-[type=success]:bg-[color-mix(in_oklch,var(--foreground)_94%,var(--primary))] data-[type=success]:text-[color-mix(in_oklch,var(--background)_55%,var(--primary))]",
        "data-[type=error]:border-destructive/25 data-[type=error]:bg-[color-mix(in_oklch,var(--foreground)_94%,var(--destructive))] data-[type=error]:text-[color-mix(in_oklch,var(--background)_35%,var(--destructive))]",
        "[--gap:--spacing(3)] [--toast-y:calc(var(--toast-index)*var(--gap))] [--toast-scale:calc(max(0,1-0.05*var(--toast-index)))]",
        "translate-x-[var(--toast-swipe-x,0px)] translate-y-[calc(var(--toast-y)+var(--toast-swipe-y,0px))] scale-(--toast-scale) motion-safe:transition-[translate,scale,opacity,height] motion-safe:duration-300 data-[swiping]:transition-none",
        "after:absolute after:bottom-full after:left-0 after:h-(--gap) after:w-full",
        "data-[expanded]:h-(--toast-height) data-[expanded]:[--toast-y:calc(var(--toast-offset)+var(--toast-index)*var(--gap))] data-[expanded]:[--toast-scale:1]",
        "data-[starting-style]:-translate-y-full data-[starting-style]:opacity-0 data-[ending-style]:-translate-y-full data-[ending-style]:opacity-0 data-[ending-style]:data-[swipe-direction=left]:-translate-x-full data-[ending-style]:data-[swipe-direction=right]:translate-x-full",
        className,
      )}
      {...props}
    />
  );
}

function ToastContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="toast-content"
      className={cn(
        "flex min-h-full items-center gap-2 overflow-hidden p-4 group-not-data-[front]/toast:opacity-0 group-data-[expanded]/toast:opacity-100",
        className,
      )}
      {...props}
    />
  );
}

const toastIcons = {
  default: null,
  success: <CircleCheckIcon aria-hidden="true" />,
  info: <InfoIcon aria-hidden="true" />,
  warning: <TriangleAlertIcon aria-hidden="true" />,
  error: <OctagonXIcon aria-hidden="true" />,
  loading: <Loader2Icon className="animate-spin" aria-hidden="true" />,
};

function ToastIcon({ type = "default" }: { type?: keyof typeof toastIcons }) {
  const icon = toastIcons[type];

  if (!icon) {
    return null;
  }

  return (
    <span
      data-slot="toast-icon"
      className="shrink-0 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4"
    >
      {icon}
    </span>
  );
}

function Toaster({
  children,
  ...props
}: Omit<React.ComponentProps<typeof ToastPrimitive.ToastRegion>, "children"> & {
  children?: React.ReactNode;
}) {
  return (
    <>
      {children}
      <ToastRegion
        toaster={toast}
        side="top"
        align="center"
        maxVisible={3}
        shortcut="alt+t"
        {...props}
      >
        {(toastItem) => (
          <Toast>
            <ToastContent>
              <ToastIcon type={toastItem.type} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <ToastPrimitive.ToastTitle className="text-sm font-medium" />
                <ToastPrimitive.ToastDescription className="text-sm" />
              </div>
              <ToastPrimitive.ToastAction
                className="shrink-0"
                render={<Button variant="outline" size="sm" />}
              />
            </ToastContent>
          </Toast>
        )}
      </ToastRegion>
    </>
  );
}

export { Toaster };
