import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions/v2";
import { getFirestore } from "firebase-admin/firestore";
import { grantMonthlyCredits, monthKey } from "./credits";
import { SCHEDULED_JOB } from "../global-options";

const PAGE = 200;
/** Stay well inside the function timeout; anything not reached is topped up the first time its owner uses LinkedLoom (ensureWorkspace). */
const BUDGET_MS = 6 * 60 * 1000;

/** Top up every workspace's free monthly credits. Safe to run twice: each workspace has one marker per month. */
export async function refillMonthlyCredits(month = monthKey(), now = () => Date.now()): Promise<{ checked: number; granted: number }> {
    const started = now();
    let checked = 0;
    let granted = 0;
    let last: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    while (now() - started < BUDGET_MS) {
        let query = getFirestore().collectionGroup("creditWallets").orderBy("__name__").limit(PAGE);
        if (last) query = query.startAfter(last);
        const page = await query.get();
        if (page.empty) break;
        for (const doc of page.docs) {
            const workspaceId = doc.ref.parent.parent?.id;
            if (!workspaceId) continue;
            checked++;
            try {
                const result = await grantMonthlyCredits(workspaceId, month);
                if (result.applied && result.granted > 0) granted++;
            } catch (error) {
                logger.error("Monthly credit refill failed for a workspace", { workspaceId, error: String(error).slice(0, 200) });
            }
        }
        last = page.docs[page.docs.length - 1];
        if (page.size < PAGE) break;
    }
    return { checked, granted };
}

export const refillCreditsMonthly = onSchedule({ schedule: "0 1 1 * *", timeZone: "Etc/UTC", timeoutSeconds: 540, ...SCHEDULED_JOB }, async () => {
    const result = await refillMonthlyCredits();
    logger.info("Monthly free credits refilled", result);
});
