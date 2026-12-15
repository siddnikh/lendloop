import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("outbox sweep", { minutes: 10 }, internal.outbox.sweep, {});
crons.interval("missed overdue run check", { hours: 1 }, internal.maintenance.missedRunCheck, {});
crons.daily("retention", { hourUTC: 3, minuteUTC: 15 }, internal.maintenance.retention, {});

export default crons;
