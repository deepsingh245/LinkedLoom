// Must be first: sets defaults (instance caps) before any function is defined.
import "./global-options";
import * as admin from "firebase-admin";

admin.initializeApp();

export * from "./ai";
export * from "./linkedin";
export * from "./linkedin-status";
export * from "./reddit";
export * from "./scheduler";
export * from "./images";
export * from "./autopilot/personas";
export * from "./ask-linkedloom/turn";
export * from "./autopilot/test-generate";
export * from "./autopilot/demo";
export * from "./autopilot/research/run";
export { researchStep } from "./autopilot/research/steps";
export * from "./autopilot/research/reaper";
export * from "./autopilot/scheduling/dispatcher";
export * from "./ai-core/connections";
export * from "./billing/grants";
export * from "./billing/sweeper";
export * from "./billing/refill";
export * from "./autopilot/approval/approve";
export * from "./publishing/callables";
export * from "./autopilot/context/callables";
export * from "./contact/callables";
export { getOpsSummary } from "./ops/summary";
export { opsAlerts } from "./ops/alerts";
export { sendQueuedMail } from "./contact/mailer";
