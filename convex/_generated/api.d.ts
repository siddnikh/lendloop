/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as activity from "../activity.js";
import type * as admin from "../admin.js";
import type * as crons from "../crons.js";
import type * as http from "../http.js";
import type * as lib_audit from "../lib/audit.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_automation from "../lib/automation.js";
import type * as lib_contracts from "../lib/contracts.js";
import type * as lib_dates from "../lib/dates.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_functions from "../lib/functions.js";
import type * as lib_hmac from "../lib/hmac.js";
import type * as lib_photos from "../lib/photos.js";
import type * as lib_profile from "../lib/profile.js";
import type * as lib_sanitize from "../lib/sanitize.js";
import type * as lib_seedWorld from "../lib/seedWorld.js";
import type * as lib_views from "../lib/views.js";
import type * as loans from "../loans.js";
import type * as maintenance from "../maintenance.js";
import type * as n8nEndpoints from "../n8nEndpoints.js";
import type * as notifications from "../notifications.js";
import type * as outbox from "../outbox.js";
import type * as seed from "../seed.js";
import type * as tools from "../tools.js";
import type * as users from "../users.js";
import type * as watches from "../watches.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  activity: typeof activity;
  admin: typeof admin;
  crons: typeof crons;
  http: typeof http;
  "lib/audit": typeof lib_audit;
  "lib/auth": typeof lib_auth;
  "lib/automation": typeof lib_automation;
  "lib/contracts": typeof lib_contracts;
  "lib/dates": typeof lib_dates;
  "lib/errors": typeof lib_errors;
  "lib/functions": typeof lib_functions;
  "lib/hmac": typeof lib_hmac;
  "lib/photos": typeof lib_photos;
  "lib/profile": typeof lib_profile;
  "lib/sanitize": typeof lib_sanitize;
  "lib/seedWorld": typeof lib_seedWorld;
  "lib/views": typeof lib_views;
  loans: typeof loans;
  maintenance: typeof maintenance;
  n8nEndpoints: typeof n8nEndpoints;
  notifications: typeof notifications;
  outbox: typeof outbox;
  seed: typeof seed;
  tools: typeof tools;
  users: typeof users;
  watches: typeof watches;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
