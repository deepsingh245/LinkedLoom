// Runs the unit tests in time zones on both sides of UTC so date handling (calendar days, "this week",
// editor date handoff) can't silently depend on the machine's zone. Works on Windows, macOS and Linux.
import { spawnSync } from "node:child_process";

const zones = ["America/Los_Angeles", "Asia/Kolkata", "Pacific/Auckland"];
let failed = false;
for (const zone of zones) {
    console.log(`\n=== TZ=${zone} ===`);
    const result = spawnSync("npx", ["vitest", "run"], { stdio: "inherit", shell: true, env: { ...process.env, TZ: zone } });
    if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
