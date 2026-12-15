"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/components/providers/auth-provider";
import { Routes } from "@/lib/routes";
import {
  STARTER_EVENT, AUTOPILOT_GUIDE_EVENT, registerStarterVisit, saveStarterState,
  registerAutopilotEntry, leaveAutopilotEntry, saveAutopilotGuideState,
  type StarterState, type AutopilotGuideState,
} from "@/lib/starter-helper";

type Step = { target: string; title: string; description: string };
const STARTER_STEPS: Step[] = [
  { target: "create", title: "Create post", description: "Write a LinkedIn post yourself or with AI help, then preview, save, or schedule it." },
  { target: "posts", title: "Posts", description: "Find drafts and scheduled posts here, and review posts that need attention." },
  { target: "calendar", title: "Calendar", description: "See when your posts are queued and open a scheduled post from its date." },
  ...(process.env.NEXT_PUBLIC_AUTOPILOT_ENABLED === "true" ? [{ target: "autopilot", title: "Autopilot", description: "Set up a persona to research topics and prepare sourced drafts for your approval." }] : []),
];

const AUTOPILOT_STEPS: Step[] = [
  { target: "intro", title: "Autopilot", description: "Personas research your topics and prepare sourced LinkedIn drafts; you decide which drafts are scheduled." },
  { target: "next", title: "Your next step", description: "This card adapts to your workspace and points to setup, draft review, or a research run." },
  { target: "personas", title: "Personas", description: "A persona holds the audience, topics, voice, posting schedule, and approval rules for a stream of posts." },
  { target: "inbox", title: "Drafts inbox", description: "Review each sourced draft here, edit it if needed, and approve it into a LinkedIn posting slot." },
  { target: "context", title: "Company context", description: "Add company or product notes so Autopilot can write with accurate details about your business." },
  { target: "runs", title: "Research runs", description: "Inspect research progress, skipped runs, and failures before deciding whether to run again." },
  { target: "stop", title: "Stop all", description: "Use this control to halt research and approvals across personas; already scheduled posts stay queued." },
  { target: "settings", title: "Autopilot settings", description: "Manage your writing voices from this menu. AI keys and credits are under Settings." },
];

type Mode = "onboarding" | "replay";
type Tour = "starter" | "autopilot";
type Box = { top: number; left: number; width: number; height: number };

function visibleTarget(name: string, tour: Tour): HTMLElement | null {
  if (typeof document === "undefined") return null;
  for (const element of document.querySelectorAll<HTMLElement>(`[${tour === "starter" ? "data-starter-target" : "data-autopilot-guide"}="${name}"]`)) {
    const style = getComputedStyle(element);
    if (element.getClientRects().length && style.visibility !== "hidden" && style.display !== "none") return element;
  }
  return null;
}

function eligibleIndex(steps: Step[], tour: Tour, from: number, direction: 1 | -1): number | null {
  for (let index = from; index >= 0 && index < steps.length; index += direction) {
    if (visibleTarget(steps[index].target, tour)) return index;
  }
  return null;
}

function fitCard(rect: DOMRect, width: number, height: number): { top: number; left: number } {
  const gap = 16;
  const margin = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left: number;
  let top: number;
  if (rect.right + gap + width <= vw - margin) {
    left = rect.right + gap;
    top = rect.top;
  } else if (rect.left - gap - width >= margin) {
    left = rect.left - gap - width;
    top = rect.top;
  } else {
    left = Math.max(margin, Math.min(rect.left, vw - width - margin));
    top = rect.bottom + gap + height <= vh - margin ? rect.bottom + gap : rect.top - gap - height;
  }
  return {
    left: Math.max(margin, Math.min(left, vw - width - margin)),
    top: Math.max(margin, Math.min(top, vh - height - margin)),
  };
}

export function StarterHelper() {
  const { user } = useAuth();
  const pathname = usePathname();
  const [state, setState] = useState<StarterState | null>(null);
  const [autopilotState, setAutopilotState] = useState<AutopilotGuideState | null>(null);
  const [activeTour, setActiveTour] = useState<Tour | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [index, setIndex] = useState(0);
  const [revision, setRevision] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState({ top: 16, left: 16 });
  const [reminder, setReminder] = useState(false);
  const [manualRequested, setManualRequested] = useState(false);
  const [autopilotManualRequested, setAutopilotManualRequested] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const startedRef = useRef(false);
  const autopilotStartedRef = useRef(false);
  const steps = activeTour === "autopilot" ? AUTOPILOT_STEPS : STARTER_STEPS;

  const persist = useCallback((next: StarterState) => {
    if (!user) return;
    saveStarterState(user.uid, next);
    setState(next);
  }, [user]);

  useEffect(() => {
    const request = () => setManualRequested(true);
    const requestAutopilot = () => setAutopilotManualRequested(true);
    window.addEventListener(STARTER_EVENT, request);
    window.addEventListener(AUTOPILOT_GUIDE_EVENT, requestAutopilot);
    return () => {
      window.removeEventListener(STARTER_EVENT, request);
      window.removeEventListener(AUTOPILOT_GUIDE_EVENT, requestAutopilot);
    };
  }, []);

  // Explicit sign-in events are recorded by the auth actions. Rehydration and route changes reuse the same event id.
  useEffect(() => {
    if (!user) return;
    const next = registerStarterVisit(user.uid);
    queueMicrotask(() => setState(next));
  }, [user?.uid, pathname, user]);

  useLayoutEffect(() => {
    if (!user) return;
    if (pathname === Routes.AUTOPILOT) {
      const next = registerAutopilotEntry(user.uid);
      queueMicrotask(() => setAutopilotState(next));
    } else {
      leaveAutopilotEntry(user.uid);
      autopilotStartedRef.current = false;
    }
  }, [user?.uid, pathname, user]);

  useEffect(() => {
    if (!user || pathname !== Routes.DASHBOARD || !state || mode) return;
    const frame = requestAnimationFrame(() => {
    if (manualRequested) {
      const first = eligibleIndex(STARTER_STEPS, "starter", 0, 1);
      if (first !== null) {
        startedRef.current = true;
        openerRef.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
        setIndex(first);
        setActiveTour("starter");
        setMode("replay");
      }
      setManualRequested(false);
      setReminder(false);
      return;
    }
    if (startedRef.current) return;
    if (state.status === "pending") {
      const first = eligibleIndex(STARTER_STEPS, "starter", state.step, 1) ?? eligibleIndex(STARTER_STEPS, "starter", 0, 1);
      if (first !== null) {
        startedRef.current = true;
        openerRef.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
        setIndex(first);
        setActiveTour("starter");
        setMode("onboarding");
      }
    } else if (state.status === "later" && state.signIns >= 3 && !state.reminderShown) {
      startedRef.current = true;
      persist({ ...state, reminderShown: true });
      setReminder(true);
    }
    });
    return () => cancelAnimationFrame(frame);
  }, [user, pathname, state, mode, manualRequested, persist]);

  useEffect(() => {
    if (!user || pathname !== Routes.AUTOPILOT || !autopilotState || mode) return;
    const openIfReady = () => {
      if (autopilotManualRequested) {
        const first = eligibleIndex(AUTOPILOT_STEPS, "autopilot", 0, 1);
        if (first === null) return;
        autopilotStartedRef.current = true;
        openerRef.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
        setIndex(first);
        setActiveTour("autopilot");
        setMode("replay");
        setAutopilotManualRequested(false);
        return;
      }
      if (autopilotStartedRef.current || autopilotState.visits > 3 ||
          !["pending", "later"].includes(autopilotState.status) ||
          autopilotState.shownEntryId === autopilotState.entryId) return;
      const first = eligibleIndex(AUTOPILOT_STEPS, "autopilot", autopilotState.step, 1)
        ?? eligibleIndex(AUTOPILOT_STEPS, "autopilot", 0, 1);
      if (first === null) return;
      autopilotStartedRef.current = true;
      openerRef.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      const next = { ...autopilotState, shownEntryId: autopilotState.entryId };
      saveAutopilotGuideState(user.uid, next);
      setAutopilotState(next);
      setIndex(first);
      setActiveTour("autopilot");
      setMode("onboarding");
    };
    const frame = requestAnimationFrame(openIfReady);
    const observer = new MutationObserver(openIfReady);
    observer.observe(document.getElementById("main") || document.body, { childList: true, subtree: true });
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [user, pathname, autopilotState, mode, autopilotManualRequested]);

  useEffect(() => {
    if (!mode || !activeTour || pathname !== (activeTour === "starter" ? Routes.DASHBOARD : Routes.AUTOPILOT)) return;
    const element = visibleTarget(steps[index].target, activeTour);
    if (!element) {
      const next = eligibleIndex(steps, activeTour, index + 1, 1) ?? eligibleIndex(steps, activeTour, index - 1, -1);
      queueMicrotask(() => {
        if (next === null) setMode(null);
        else setIndex(next);
      });
      return;
    }
    element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
    const update = () => {
      if (visibleTarget(steps[index].target, activeTour) !== element) { setRevision((value) => value + 1); return; }
      const rect = element.getBoundingClientRect();
      const pad = 5;
      setBox({ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 });
      const width = Math.min(320, window.innerWidth - 24);
      const height = cardRef.current?.getBoundingClientRect().height || 260;
      setCard(fitCard(rect, width, height));
    };
    const frame = requestAnimationFrame(update);
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (cardRef.current) observer.observe(cardRef.current);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [mode, activeTour, index, pathname, revision, steps]);

  const close = (action: "later" | "skip" | "done" | "replay") => {
    if (mode === "onboarding" && action !== "replay") {
      const status = action === "skip" ? "skipped" : action === "done" ? "done" : "later";
      if (activeTour === "starter" && state) persist({ ...state, step: index, status });
      if (activeTour === "autopilot" && autopilotState && user) {
        const next: AutopilotGuideState = { ...autopilotState, step: index, status };
        saveAutopilotGuideState(user.uid, next);
        setAutopilotState(next);
      }
    }
    setMode(null);
    setActiveTour(null);
    setBox(null);
  };

  const continueGuide = () => {
    const next = eligibleIndex(STARTER_STEPS, "starter", state?.step ?? 0, 1) ?? eligibleIndex(STARTER_STEPS, "starter", 0, 1);
    setReminder(false);
    if (next !== null) {
      openerRef.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      setIndex(next);
      setActiveTour("starter");
      setMode("onboarding");
    }
  };

  const move = (direction: 1 | -1) => {
    const next = eligibleIndex(steps, activeTour || "starter", index + direction, direction);
    if (next !== null) setIndex(next);
    else if (direction === 1) close("done");
  };

  const step = steps[index] ?? steps[0];
  const tour = activeTour || "starter";
  const eligible = steps.map((item, itemIndex) => visibleTarget(item.target, tour) ? itemIndex : null).filter((value): value is number => value !== null);
  const ordinal = eligible.indexOf(index) + 1;
  const last = eligibleIndex(steps, tour, index + 1, 1) === null;
  const first = eligibleIndex(steps, tour, index - 1, -1) === null;
  const hole = box && `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${box.left}px ${box.top}px, ${box.left}px ${box.top + box.height}px, ${box.left + box.width}px ${box.top + box.height}px, ${box.left + box.width}px ${box.top}px, ${box.left}px ${box.top}px)`;

  return (
    <>
      {reminder && pathname === Routes.DASHBOARD && (
        <div className="fixed bottom-20 right-3 z-40 w-[min(320px,calc(100vw-24px))] rounded-xl border border-border bg-card p-4 text-card-foreground shadow-xl lg:bottom-5" role="status">
          <p className="text-sm font-semibold">Continue setup guide</p>
          <p className="mt-1 text-xs text-muted-foreground">Pick up where you left off in the LinkedLoom tour.</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={continueGuide}>Continue</Button>
            <Button size="sm" variant="outline" onClick={() => { if (state) persist({ ...state, status: "dismissed" }); setReminder(false); }}>Dismiss</Button>
          </div>
        </div>
      )}
      <Dialog open={mode !== null} onOpenChange={(open) => { if (!open && mode) close(mode === "onboarding" ? "later" : "replay"); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70" style={hole ? { clipPath: hole } : undefined} />
          {/* The clear layer blocks the highlighted control; only the guide buttons can advance the tour. */}
          <div className="fixed inset-0 z-[51]" aria-hidden="true" />
          {box && <div className="pointer-events-none fixed z-[51] rounded-lg ring-2 ring-primary ring-offset-2 ring-offset-background" style={box} aria-hidden="true" />}
          <DialogPrimitive.Content
            ref={cardRef}
            className="fixed z-[52] w-[min(320px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-xl border border-border bg-card p-4 text-card-foreground shadow-2xl focus:outline-none"
            style={card}
            onEscapeKeyDown={(event) => { event.preventDefault(); close(mode === "onboarding" ? "later" : "replay"); }}
            onInteractOutside={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              // Focus after Radix has removed its modal focus guards and restored the page.
              requestAnimationFrame(() => {
                const opener = openerRef.current;
                const fallback = document.querySelector<HTMLElement>("main h1");
                const destination = opener?.isConnected ? opener : fallback;
                if (destination && !destination.hasAttribute("tabindex")) destination.setAttribute("tabindex", "-1");
                destination?.focus();
              });
            }}
          >
            <p className="text-xs font-medium text-muted-foreground" aria-live="polite">Step {ordinal} of {eligible.length}: {step.title}</p>
            <DialogTitle className="mt-2 text-base">{step.title}</DialogTitle>
            <DialogDescription className="mt-2 leading-relaxed">{step.description}</DialogDescription>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {!first && <Button size="sm" variant="outline" onClick={() => move(-1)}>Back</Button>}
              <Button size="sm" onClick={() => last ? close("done") : move(1)}>{last ? "Done" : "Next"}</Button>
              <Button size="sm" variant="ghost" onClick={() => close(mode === "onboarding" ? "later" : "replay")}>Later</Button>
              {mode === "onboarding" && <Button size="sm" variant="ghost" onClick={() => close("skip")}>Skip tour</Button>}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </Dialog>
    </>
  );
}
