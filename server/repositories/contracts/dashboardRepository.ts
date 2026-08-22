import {
  dashboardSummaryQuerySchema,
  type DashboardSummaryDto,
  type DashboardSummaryQuery,
} from "@shared/crm";
import { z } from "zod";

export type DashboardRepositoryQuery = z.infer<
  typeof dashboardSummaryQuerySchema
>;

export interface DashboardRepository {
  summary(input?: DashboardSummaryQuery): Promise<DashboardSummaryDto>;
}
