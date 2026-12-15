"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { AlertCircleIcon, CheckIcon, InfoIcon, Loader2Icon, TriangleAlertIcon } from "lucide-react"

const ICON = "flex size-6 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <span className={`${ICON} bg-primary text-primary-foreground`}>
            <CheckIcon strokeWidth={3} />
          </span>
        ),
        info: (
          <span className={`${ICON} bg-secondary text-secondary-foreground`}>
            <InfoIcon strokeWidth={2.5} />
          </span>
        ),
        warning: (
          <span className={`${ICON} bg-status-requested text-status-requested-foreground`}>
            <TriangleAlertIcon strokeWidth={2.5} />
          </span>
        ),
        error: (
          <span className={`${ICON} bg-status-overdue text-status-overdue-foreground`}>
            <AlertCircleIcon strokeWidth={2.5} />
          </span>
        ),
        loading: (
          <span className={`${ICON} bg-muted text-muted-foreground`}>
            <Loader2Icon className="animate-spin" />
          </span>
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "transparent",
          "--border-radius": "20px",
          "--width": "380px",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast !gap-3 !py-3.5 !pr-4 !pl-3.5 !shadow-lg !font-sans",
          icon: "!m-0 !size-6",
          title: "!text-sm !font-medium !leading-5",
          description: "!text-sm !text-muted-foreground",
          actionButton: "!h-8 !rounded-full !bg-primary !px-3 !text-xs !font-semibold !text-primary-foreground",
          cancelButton: "!h-8 !rounded-full !px-3 !text-xs",
          closeButton: "!size-6 !border-0 !bg-popover !text-muted-foreground !shadow-sm hover:!text-foreground",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
