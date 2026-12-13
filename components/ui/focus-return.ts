"use client"

import * as React from "react"

type AutoFocusHandler = (event: Event) => void

/**
 * Radix dialogs only return focus to a <DialogTrigger>. Most LinkedLoom dialogs are opened from an ordinary button
 * (state-controlled), so focus fell back to <body> on close. This remembers what had focus when the dialog opened and
 * returns there; if that element is gone (e.g. the row was removed), focus goes to the page heading instead, so
 * keyboard and screen-reader users never lose their place.
 */
export function useFocusReturn(handlers: { onOpenAutoFocus?: AutoFocusHandler; onCloseAutoFocus?: AutoFocusHandler }) {
  const returnTo = React.useRef<HTMLElement | null>(null)

  const onOpenAutoFocus = React.useCallback((event: Event) => {
    const active = document.activeElement
    let target = active instanceof HTMLElement && active !== document.body ? active : null
    // Opened from a dropdown menu item: the menu is about to unmount, so return to the button that opened the menu
    // (Radix labels the menu with its trigger's id).
    const menu = target?.closest<HTMLElement>('[role="menu"]')
    const menuTrigger = menu?.getAttribute("aria-labelledby")
    if (menuTrigger) target = document.getElementById(menuTrigger) ?? target
    returnTo.current = target
    handlers.onOpenAutoFocus?.(event)
  }, [handlers])

  const onCloseAutoFocus = React.useCallback((event: Event) => {
    handlers.onCloseAutoFocus?.(event)
    if (event.defaultPrevented) return
    const target = returnTo.current
    returnTo.current = null
    if (target && target.isConnected && !target.hasAttribute("disabled")) {
      event.preventDefault()
      target.focus()
      return
    }
    const heading = document.querySelector<HTMLElement>("main h1")
    if (heading) {
      event.preventDefault()
      if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1")
      heading.focus()
    }
  }, [handlers])

  return { onOpenAutoFocus, onCloseAutoFocus }
}
