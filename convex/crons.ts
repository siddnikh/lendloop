import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("outbox sweep", { minutes: 10 }, internal.outbox.sweep, {});
crons.interval("missed overdue run check", { hours: 1 }, internal.maintenance.missedRunCheck, {});
crons.daily("day rollover", { hourUTC: 0, minuteUTC: 0 }, internal.loans.dailyRollover, {});
crons.daily("loan reminders", { hourUTC: 8, minuteUTC: 0 }, internal.notifications.sendLoanReminders, {});
// Riya, the brand-new reviewer account, starts every day with no data so the tour shows again.
crons.daily("reset fresh reviewer", { hourUTC: 3, minuteUTC: 0 }, internal.seed.resetFresh, {});
crons.daily("retention", { hourUTC: 3, minuteUTC: 15 }, internal.maintenance.retention, {});

export default crons;
