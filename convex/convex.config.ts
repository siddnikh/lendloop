import { defineApp } from "convex/server";
import { v } from "convex/values";

export default defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    ADMIN_EMAILS: v.string(),
    APP_URL: v.string(),
    N8N_REQUEST_WEBHOOK_URL: v.string(),
    CONVEX_TO_N8N_HMAC_SECRET: v.string(),
    N8N_TO_CONVEX_HMAC_SECRET: v.string(),
    OPS_DISCORD_WEBHOOK_URL: v.optional(v.string()),
  },
});
