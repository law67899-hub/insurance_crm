import type { CrmId, HouseholdListQuery, HouseholdTreeDto } from "@shared/crm";

export interface HouseholdRepository {
  list(input: HouseholdListQuery): Promise<HouseholdTreeDto[]>;
  get(householdId: CrmId): Promise<HouseholdTreeDto>;
}
