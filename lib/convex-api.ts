import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";

export { api };
export type { Id } from "@/convex/_generated/dataModel";
export type {
  ActivityItem,
  AdminLoanView,
  Availability,
  Category,
  Condition,
  DateRange,
  LoanStatus,
  LoanView,
  Me,
  MyToolCard,
  PublicPerson,
  ToolCard,
  ToolDetail,
} from "@/convex/lib/views";

export type PublicTool = FunctionReturnType<typeof api.tools.listPublic>[number];
export type Lender = FunctionReturnType<typeof api.admin.listLenders>[number];
export type IntegrationHealth = FunctionReturnType<typeof api.admin.integrationHealth>;
export type LoanDetail = FunctionReturnType<typeof api.loans.get>;
