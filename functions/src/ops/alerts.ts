import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { SCHEDULED_JOB } from "../global-options";
import { buildOpsSummary, type OpsSummary } from "./summary";

/**
 * Hourly health check. When something crosses a threshold it emails the owner through the existing mail
 * queue (`mail` collection → sendQueuedMail). Each kind of alert is sent at most once per OPS_ALERT_REPEAT_HOURS
 * (state in system/opsAlerts, server-only). No recipient configured → it only logs.
 */

const num = (name: string, fallback: number) => {
    const v = Number(process.env[name]);
    return Number.isFinite(v) && v >= 0 ? v : fallback;
};

export const OPS_THRESHOLDS = {
    /** Failed research runs in the last 24 h. */
    failedRuns24h: num("OPS_ALERT_FAILED_RUNS", 5),
    /** AI cost in USD in the last 24 h. */
    spend24hUsd: num("OPS_ALERT_DAILY_SPEND_USD", 20),
    /** Posts that became FAILED / MISSED / need a check in the last 24 h. */
    publishProblems24h: num("OPS_ALERT_PUBLISH_PROBLEMS", 3),
    /** Minutes since the publisher last finished a sweep (it runs every 10 min). */
    heartbeatMinutes: num("OPS_ALERT_HEARTBEAT_MINUTES", 45),
    /** Credit holds past their expiry that the sweeper hasn't released. */
    stuckReservations: num("OPS_ALERT_STUCK_RESERVATIONS", 10),
};

export const ALERT_REPEAT_MS = num("OPS_ALERT_REPEAT_HOURS", 6) * 3_600_000;

export type AlertKind = "failedRuns" | "spend" | "publishProblems" | "publisherDown" | "stuckReservations";

export interface Alert {
    kind: AlertKind;
    message: string;
}

/** Pure: which alerts the summary triggers (0 thresholds turn a check off). */
export function alertsFor(summary: OpsSummary, t = OPS_THRESHOLDS): Alert[] {
    const alerts: Alert[] = [];
    const failed = summary.runs.last24h.failed ?? 0;
    if (t.failedRuns24h && failed >= t.failedRuns24h) {
        alerts.push({ kind: "failedRuns", message: `${failed} research runs failed in the last 24 hours (failure rate ${Math.round(summary.runs.failureRate24h * 100)}%).` });
    }
    if (t.spend24hUsd && summary.spend.last24hUsd >= t.spend24hUsd) {
        alerts.push({ kind: "spend", message: `AI spend in the last 24 hours is $${summary.spend.last24hUsd.toFixed(2)} (alert at $${t.spend24hUsd}).` });
    }
    if (t.publishProblems24h && summary.publishing.problems24h >= t.publishProblems24h) {
        alerts.push({ kind: "publishProblems", message: `${summary.publishing.problems24h} posts failed, were missed or need a check in the last 24 hours.` });
    }
    const minutes = summary.publishing.heartbeat.minutesAgo;
    // No heartbeat yet means the publisher has never run (fresh project) – not an outage.
    if (t.heartbeatMinutes && minutes !== null && minutes >= t.heartbeatMinutes) {
        alerts.push({ kind: "publisherDown", message: `The publisher last finished a run ${minutes} minutes ago (it should run every 10 minutes). Scheduled posts may be waiting.` });
    }
    if (t.stuckReservations && summary.credits.stuckReservations >= t.stuckReservations) {
        alerts.push({ kind: "stuckReservations", message: `${summary.credits.stuckReservations} credit holds are past their expiry and not released.` });
    }
    return alerts;
}

/** Pure: drop alerts of a kind that was already sent within the repeat window. */
export function dueAlerts(alerts: Alert[], lastSent: Partial<Record<AlertKind, number>>, now: number, repeatMs = ALERT_REPEAT_MS): Alert[] {
    return alerts.filter((a) => !lastSent[a.kind] || now - (lastSent[a.kind] as number) >= repeatMs);
}

const recipient = () => (process.env.OPS_ALERT_EMAIL || process.env.CONTACT_INBOX_EMAIL || "").trim();

/** Check and send. Exported for tests. Returns the alerts that were sent (or would have been, without a recipient). */
export async function runOpsAlerts(now = Date.now()): Promise<Alert[]> {
    const summary = await buildOpsSummary(now);
    const db = getFirestore();
    const stateRef = db.doc("system/opsAlerts");
    const to = recipient();

    const sent = await db.runTransaction(async (tx) => {
        const lastSent = ((await tx.get(stateRef)).data()?.lastSent ?? {}) as Partial<Record<AlertKind, number>>;
        const due = dueAlerts(alertsFor(summary), lastSent, now);
        if (!due.length) return due;
        const next = { ...lastSent };
        for (const a of due) next[a.kind] = now;
        tx.set(stateRef, { lastSent: next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        if (to) {
            tx.create(db.collection("mail").doc(), {
                to,
                message: {
                    subject: `LinkedLoom alert: ${due.map((a) => a.kind).join(", ")}`,
                    text: [
                        "Something in LinkedLoom needs a look:",
                        "",
                        ...due.map((a) => `- ${a.message}`),
                        "",
                        "Open /admin/ops in the app for details. This alert repeats at most every few hours while the problem lasts.",
                    ].join("\n"),
                },
                kind: "ops-alert",
                createdAt: FieldValue.serverTimestamp(),
            });
        }
        return due;
    });

    if (sent.length) {
        if (to) logger.warn("Ops alert sent", { kinds: sent.map((a) => a.kind) });
        else logger.error("Ops alert (no OPS_ALERT_EMAIL or CONTACT_INBOX_EMAIL set, so not emailed)", { alerts: sent });
    }
    return sent;
}

export const opsAlerts = onSchedule({ schedule: "every 60 minutes", ...SCHEDULED_JOB }, async () => {
    await runOpsAlerts();
});
