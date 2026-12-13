export const STARTER_VERSION = 1;
export const STARTER_EVENT = "linkedloom:starter-guide:start";

type Status = "pending" | "later" | "dismissed" | "skipped" | "done";

export type StarterState = {
  signIns: number;
  lastSignInId: string | null;
  status: Status;
  step: number;
  reminderShown: boolean;
};

type SignInEvent = { uid: string; id: string };

const stateKey = (uid: string) => `linkedloom:starter:v${STARTER_VERSION}:${uid}`;
const SIGN_IN_KEY = "linkedloom:starter:sign-in";

export function recordSuccessfulSignIn(uid: string) {
  try {
    const event: SignInEvent = { uid, id: crypto.randomUUID() };
    localStorage.setItem(SIGN_IN_KEY, JSON.stringify(event));
  } catch {
    // The guide still works for this visit when storage is unavailable.
  }
}

export function readStarterState(uid: string): StarterState | null {
  try {
    const value = localStorage.getItem(stateKey(uid));
    return value ? JSON.parse(value) as StarterState : null;
  } catch {
    return null;
  }
}

export function saveStarterState(uid: string, state: StarterState) {
  try {
    localStorage.setItem(stateKey(uid), JSON.stringify(state));
  } catch {
    // Storage may be disabled; the current guide remains usable.
  }
}

export function registerStarterVisit(uid: string): StarterState {
  let event: SignInEvent | null = null;
  try {
    event = JSON.parse(localStorage.getItem(SIGN_IN_KEY) || "null") as SignInEvent | null;
  } catch {
    // Ignore a malformed or unavailable event.
  }
  const id = event?.uid === uid ? event.id : null;
  const existing = readStarterState(uid);
  if (!existing) {
    const state: StarterState = { signIns: 1, lastSignInId: id, status: "pending", step: 0, reminderShown: false };
    saveStarterState(uid, state);
    return state;
  }
  if (id && id !== existing.lastSignInId) {
    const state = { ...existing, signIns: existing.signIns + 1, lastSignInId: id };
    saveStarterState(uid, state);
    return state;
  }
  return existing;
}

export function requestStarterReplay() {
  window.dispatchEvent(new Event(STARTER_EVENT));
}

export const AUTOPILOT_GUIDE_EVENT = "linkedloom:autopilot-guide:start";
const AUTOPILOT_GUIDE_VERSION = 1;
const autopilotStateKey = (uid: string) => `linkedloom:autopilot-guide:v${AUTOPILOT_GUIDE_VERSION}:${uid}`;
const autopilotEntryKey = (uid: string) => `linkedloom:autopilot-guide:entry:${uid}`;

export type AutopilotGuideState = {
  visits: number;
  entryId: string;
  shownEntryId: string | null;
  status: "pending" | "later" | "skipped" | "done";
  step: number;
};

export function readAutopilotGuideState(uid: string): AutopilotGuideState | null {
  try {
    const value = localStorage.getItem(autopilotStateKey(uid));
    return value ? JSON.parse(value) as AutopilotGuideState : null;
  } catch {
    return null;
  }
}

export function saveAutopilotGuideState(uid: string, state: AutopilotGuideState) {
  try { localStorage.setItem(autopilotStateKey(uid), JSON.stringify(state)); } catch { /* Browser storage may be disabled. */ }
}

/** A route entry counts once; refreshes and auth rehydration keep the same sessionStorage id. */
export function registerAutopilotEntry(uid: string): AutopilotGuideState {
  const existing = readAutopilotGuideState(uid);
  let entryId: string;
  try {
    entryId = sessionStorage.getItem(autopilotEntryKey(uid)) || crypto.randomUUID();
    sessionStorage.setItem(autopilotEntryKey(uid), entryId);
  } catch {
    entryId = existing?.entryId || crypto.randomUUID();
  }
  if (existing?.entryId === entryId) return existing;
  const state: AutopilotGuideState = {
    visits: (existing?.visits || 0) + 1,
    entryId,
    shownEntryId: existing?.shownEntryId || null,
    status: existing?.status || "pending",
    step: existing?.step || 0,
  };
  saveAutopilotGuideState(uid, state);
  return state;
}

export function leaveAutopilotEntry(uid: string) {
  try { sessionStorage.removeItem(autopilotEntryKey(uid)); } catch { /* Ignore unavailable storage. */ }
}

export function requestAutopilotGuideReplay() {
  window.dispatchEvent(new Event(AUTOPILOT_GUIDE_EVENT));
}
