import { setGlobalOptions } from "firebase-functions/v2";

/**
 * Defaults for every function. Imported first in index.ts so it runs before any function is defined.
 * A cap on instances bounds the bill if traffic spikes or someone hammers an endpoint; functions that
 * need a different value set their own (contact/mail are lower, scheduled jobs run one at a time).
 */
export const DEFAULT_MAX_INSTANCES = Number(process.env.FUNCTIONS_MAX_INSTANCES || 10);

setGlobalOptions({ maxInstances: DEFAULT_MAX_INSTANCES });

/** Scheduled jobs: one instance is enough and avoids two sweeps racing each other. */
export const SCHEDULED_JOB = { maxInstances: 1 } as const;
