import { customCtx, customMutation, customQuery } from "convex-helpers/server/customFunctions";
// eslint-disable-next-line no-restricted-imports -- the builders wrap the raw ones.
import { mutation, query } from "../_generated/server";
import { requireAdmin, requireUser } from "./auth";

// The role is re-checked against the users table and the current token on every call, never
// taken from arguments.
export const userQuery = customQuery(
  query,
  customCtx(async (ctx) => ({ user: await requireUser(ctx) })),
);

export const userMutation = customMutation(
  mutation,
  customCtx(async (ctx) => ({ user: await requireUser(ctx) })),
);

export const adminQuery = customQuery(
  query,
  customCtx(async (ctx) => ({ user: await requireAdmin(ctx) })),
);

export const adminMutation = customMutation(
  mutation,
  customCtx(async (ctx) => ({ user: await requireAdmin(ctx) })),
);
