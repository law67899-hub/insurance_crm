import { eq, and, desc, sql, inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  users,
  clients,
  policies,
  familyRelations,
  schedules,
  claimRecords,
  reminders,
  attachments,
  calendarAuthorizations,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import {
  Client360UpdateInput,
  FormalClient,
  FormalClient360,
  FormalInteraction,
  SupabaseAdapterError,
  SupabaseRestClient,
} from "./_core/supabaseRest";
import type { CrmSession } from "./auth/crmSession";
import {
  createDemoRepositories,
  createRepositories,
  createSupabaseRepositories,
} from "./repositories/createRepositories";
import {
  createDemoClaimRecord,
  createDemoClient,
  createDemoReminder,
  createDemoSchedule,
  deleteDemoClaimRecord,
  deleteDemoClient,
  deleteDemoSchedule,
  getDemoClaimRecordById,
  getDemoClaimRecordsByClientId,
  getDemoClaimRecordsByUserId,
  getDemoClientById,
  getDemoClientsByUserId,
  createDemoEnterprisePolicy,
  createDemoFamilyRelation,
  createDemoOrganization,
  createDemoPolicy,
  deleteDemoFamilyRelation,
  deleteDemoPolicy,
  getDemoEnterprisePoliciesByUserId,
  getDemoFamilyRelationsByClientId,
  getDemoFamilyRelationsByUserId,
  getDemoOrganizationsByUserId,
  getDemoPoliciesByClientId,
  getDemoPoliciesByUserId,
  getDemoPolicyById,
  getDemoRemindersByUserId,
  getDemoScheduleById,
  getDemoSchedulesByClientId,
  getDemoSchedulesByUserId,
  createDemoInteraction,
  getDemoInteractionsByClientId,
  getDemoClient360,
  updateDemoClient360,
  updateDemoClaimRecord,
  updateDemoPolicy,
  updateDemoClient,
  updateDemoReminder,
  updateDemoSchedule,
} from "./_core/demoStore";

let _db: ReturnType<typeof drizzle> | null = null;
let _supabase: SupabaseRestClient | null = null;

const getSupabaseClient = () => {
  if (!_supabase) _supabase = new SupabaseRestClient();
  return _supabase;
};

/**
 * New CRM callers must provide the authenticated request session.  The
 * compatibility functions below keep their historical signatures for legacy
 * routes, while session-aware calls are routed through the provider-neutral
 * repositories and therefore cannot use a static Supabase JWT fallback.
 */
const getCrmRepositories = (session: CrmSession) =>
  createRepositories({
    provider: ENV.dataProvider,
    session,
    demoFactory: context =>
      createDemoRepositories({
        session: context.session,
        provider: "demo",
      }),
    supabaseFactory: context =>
      createSupabaseRepositories({
        session: context.session,
        provider: "supabase",
      }),
  });

const toLegacyClientId = (clientId: number | string) => {
  if (typeof clientId === "number" && Number.isInteger(clientId))
    return clientId;
  if (typeof clientId === "string" && /^\d+$/.test(clientId))
    return Number(clientId);
  throw new SupabaseAdapterError(
    "Legacy MySQL records require numeric identifiers",
    "SUPABASE_INVALID_ID",
    400
  );
};

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (ENV.dataProvider !== "legacy_mysql") return null;
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ============ 客戶相關查詢 ============

export async function getClientsByUserId(
  userId: number
): Promise<FormalClient[] | (typeof clients.$inferSelect)[]> {
  if (ENV.dataProvider === "supabase") return getSupabaseClient().listClients();
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoClientsByUserId(userId) : [];
  return db.select().from(clients).where(eq(clients.userId, userId));
}

export async function getClientById(
  clientId: number | string
): Promise<FormalClient | typeof clients.$inferSelect | undefined> {
  if (ENV.dataProvider === "supabase")
    return getSupabaseClient().getClient(clientId);
  const legacyClientId = toLegacyClientId(clientId);
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoClientById(legacyClientId) : undefined;
  const result = await db
    .select()
    .from(clients)
    .where(eq(clients.id, legacyClientId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createClient(data: typeof clients.$inferInsert) {
  if (ENV.dataProvider === "supabase")
    return getSupabaseClient().createClient(data as Record<string, unknown>);
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return createDemoClient(data);
    throw new Error("Database not available");
  }
  const result = await db.insert(clients).values(data);
  return result;
}

export async function updateClient(
  clientId: number | string,
  data: Partial<typeof clients.$inferInsert>
) {
  if (ENV.dataProvider === "supabase")
    return getSupabaseClient().updateClient(
      clientId,
      data as Record<string, unknown>
    );
  const legacyClientId = toLegacyClientId(clientId);
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return updateDemoClient(legacyClientId, data);
    throw new Error("Database not available");
  }
  return db.update(clients).set(data).where(eq(clients.id, legacyClientId));
}

export async function deleteClient(clientId: number | string) {
  if (ENV.dataProvider === "supabase")
    return getSupabaseClient().archiveClient(clientId);
  const legacyClientId = toLegacyClientId(clientId);
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return deleteDemoClient(legacyClientId);
    throw new Error("Database not available");
  }
  return db.delete(clients).where(eq(clients.id, legacyClientId));
}

export async function getClient360ById(
  clientId: number | string,
  session?: CrmSession
): Promise<FormalClient360 | ReturnType<typeof getDemoClient360> | undefined> {
  if (session) {
    return getCrmRepositories(session).clients.get360(
      String(clientId)
    ) as unknown as FormalClient360;
  }
  if (ENV.dataProvider === "supabase")
    return getSupabaseClient().getClient360(clientId);
  const legacyClientId = toLegacyClientId(clientId);
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoClient360(legacyClientId) : undefined;
  // The legacy MySQL path is deliberately read-only until the formal provider
  // is selected; client 360 writes must never silently drop new fields.
  return undefined;
}

export async function updateClient360(
  clientId: number | string,
  input: Client360UpdateInput,
  session?: CrmSession
) {
  if (session) {
    return getCrmRepositories(session).clients.save360({
      clientId: String(clientId),
      payload: input as never,
    });
  }
  if (ENV.dataProvider === "supabase")
    return getSupabaseClient().updateClient360(clientId, input);
  const legacyClientId = toLegacyClientId(clientId);
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return updateDemoClient360(legacyClientId, input);
    throw new Error("Database not available");
  }
  throw new Error(
    "Legacy client 360 adapter is not connected to the formal PostgreSQL schema"
  );
}

// ============ 客戶互動／拜訪紀錄 ============

export type CreateInteractionInput = {
  clientId: number | string;
  channel:
    | "visit"
    | "phone"
    | "line"
    | "email"
    | "video"
    | "counter"
    | "web"
    | "other";
  occurredAt: Date;
  subject: string;
  content?: string;
  outcome?: string;
  nextAction?: string;
  nextContactAt?: Date;
  visitDetails?: {
    locationKind:
      | "advisor_office"
      | "client_home"
      | "client_company"
      | "online"
      | "public_place"
      | "other";
    location?: string;
    attendeeNames?: string;
    purpose?: string;
    keyNeeds?: string;
    recommendation?: string;
    decision?: string;
    consentConfirmed: boolean;
  };
};

export async function getInteractionsByClientId(
  clientId: number | string,
  session?: CrmSession
): Promise<
  FormalInteraction[] | ReturnType<typeof getDemoInteractionsByClientId>
> {
  if (session) {
    return getCrmRepositories(session).interactions.list(
      String(clientId)
    ) as never;
  }
  if (ENV.dataProvider === "supabase")
    return getSupabaseClient().listInteractions(clientId);
  const legacyClientId = toLegacyClientId(clientId);
  const db = await getDb();
  if (!db)
    return ENV.demoMode ? getDemoInteractionsByClientId(legacyClientId) : [];
  // The legacy MySQL schema intentionally has no interactions table. Keep this
  // path empty until the formal PostgreSQL adapter is enabled.
  return [];
}

export async function createInteraction(
  data: CreateInteractionInput,
  session?: CrmSession
) {
  if (session) {
    return getCrmRepositories(session).interactions.create({
      clientId: String(data.clientId),
      channel: data.channel,
      occurredAt: data.occurredAt.toISOString(),
      subject: data.subject,
      visitDetails: data.visitDetails
        ? {
            locationKind: data.visitDetails.locationKind,
            location: data.visitDetails.location ?? null,
            attendeeNames: data.visitDetails.attendeeNames ?? null,
            purpose: data.visitDetails.purpose ?? null,
            keyNeeds: data.visitDetails.keyNeeds ?? null,
            recommendation: data.visitDetails.recommendation ?? null,
            decision: data.visitDetails.decision ?? null,
            consentConfirmed: data.visitDetails.consentConfirmed,
          }
        : undefined,
    });
  }
  if (ENV.dataProvider === "supabase") {
    return getSupabaseClient().createInteraction(data);
  }
  const legacyClientId = toLegacyClientId(data.clientId);
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) {
      return createDemoInteraction({
        clientId: legacyClientId,
        channel: data.channel,
        occurredAt: data.occurredAt,
        subject: data.subject,
        content: data.content ?? null,
        outcome: data.outcome ?? null,
        nextAction: data.nextAction ?? null,
        nextContactAt: data.nextContactAt ?? null,
        visitDetails: data.visitDetails
          ? {
              locationKind: data.visitDetails.locationKind,
              location: data.visitDetails.location ?? null,
              attendeeNames: data.visitDetails.attendeeNames ?? null,
              purpose: data.visitDetails.purpose ?? null,
              keyNeeds: data.visitDetails.keyNeeds ?? null,
              recommendation: data.visitDetails.recommendation ?? null,
              decision: data.visitDetails.decision ?? null,
              consentConfirmed: data.visitDetails.consentConfirmed,
            }
          : null,
      });
    }
    throw new Error("Database not available");
  }
  throw new Error(
    "Legacy interaction adapter is not connected to the formal PostgreSQL schema"
  );
}

// ============ 保單相關查詢 ============

export async function getPoliciesByClientId(clientId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoPoliciesByClientId(clientId) : [];
  return db.select().from(policies).where(eq(policies.clientId, clientId));
}

export async function getPoliciesByUserId(userId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoPoliciesByUserId(userId) : [];
  const rows = await db
    .select()
    .from(policies)
    .innerJoin(clients, eq(policies.clientId, clients.id))
    .where(eq(clients.userId, userId));
  return rows.map(row => row.policies);
}

export async function getPolicyById(policyId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoPolicyById(policyId) : undefined;
  const result = await db
    .select()
    .from(policies)
    .where(eq(policies.id, policyId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createPolicy(data: typeof policies.$inferInsert) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return createDemoPolicy(data);
    throw new Error("Database not available");
  }
  const result = await db.insert(policies).values(data);
  return result;
}

export async function updatePolicy(
  policyId: number,
  data: Partial<typeof policies.$inferInsert>
) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return updateDemoPolicy(policyId, data);
    throw new Error("Database not available");
  }
  return db.update(policies).set(data).where(eq(policies.id, policyId));
}

export async function deletePolicy(policyId: number) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return deleteDemoPolicy(policyId);
    throw new Error("Database not available");
  }
  return db.delete(policies).where(eq(policies.id, policyId));
}

// ============ 家庭關係相關查詢 ============

export async function getFamilyRelationsByClientId(clientId: number) {
  const db = await getDb();
  if (!db)
    return ENV.demoMode ? getDemoFamilyRelationsByClientId(clientId) : [];
  return db
    .select()
    .from(familyRelations)
    .where(eq(familyRelations.primaryClientId, clientId));
}

export async function getFamilyRelationsByUserId(userId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoFamilyRelationsByUserId(userId) : [];

  const ownedClients = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.userId, userId));
  const clientIds = ownedClients.map(client => client.id);
  if (clientIds.length === 0) return [];

  return db
    .select()
    .from(familyRelations)
    .where(
      or(
        inArray(familyRelations.primaryClientId, clientIds),
        inArray(familyRelations.relatedClientId, clientIds)
      )
    );
}

export async function createFamilyRelation(
  data: typeof familyRelations.$inferInsert
) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return createDemoFamilyRelation(data);
    throw new Error("Database not available");
  }
  return db.insert(familyRelations).values(data);
}

export async function deleteFamilyRelation(relationId: number) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return deleteDemoFamilyRelation(relationId);
    throw new Error("Database not available");
  }
  return db.delete(familyRelations).where(eq(familyRelations.id, relationId));
}

// ============ 企業客戶與企業保單（本機 demo adapter） ============

export async function getOrganizationsByUserId(userId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoOrganizationsByUserId(userId) : [];
  // Formal organization tables belong to the PostgreSQL/Supabase migration.
  // Do not silently write to the legacy MySQL schema.
  return [];
}

export async function createOrganization(
  data: Parameters<typeof createDemoOrganization>[0]
) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return createDemoOrganization(data);
    throw new Error("Database not available");
  }
  throw new Error(
    "Organization adapter is not connected to the formal PostgreSQL schema"
  );
}

export async function getEnterprisePoliciesByUserId(userId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoEnterprisePoliciesByUserId(userId) : [];
  return [];
}

export async function createEnterprisePolicy(
  data: Parameters<typeof createDemoEnterprisePolicy>[0]
) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return createDemoEnterprisePolicy(data);
    throw new Error("Database not available");
  }
  throw new Error(
    "Enterprise policy adapter is not connected to the formal PostgreSQL schema"
  );
}

// ============ 排程相關查詢 ============

export async function getSchedulesByUserId(userId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoSchedulesByUserId(userId) : [];
  return db
    .select()
    .from(schedules)
    .where(eq(schedules.userId, userId))
    .orderBy(desc(schedules.startTime));
}

export async function getSchedulesByClientId(clientId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoSchedulesByClientId(clientId) : [];
  return db
    .select()
    .from(schedules)
    .where(eq(schedules.clientId, clientId))
    .orderBy(desc(schedules.startTime));
}

export async function getScheduleById(scheduleId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoScheduleById(scheduleId) : undefined;
  const result = await db
    .select()
    .from(schedules)
    .where(eq(schedules.id, scheduleId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createSchedule(data: typeof schedules.$inferInsert) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return createDemoSchedule(data);
    throw new Error("Database not available");
  }
  return db.insert(schedules).values(data);
}

export async function updateSchedule(
  scheduleId: number,
  data: Partial<typeof schedules.$inferInsert>
) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return updateDemoSchedule(scheduleId, data);
    throw new Error("Database not available");
  }
  return db.update(schedules).set(data).where(eq(schedules.id, scheduleId));
}

export async function deleteSchedule(scheduleId: number) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return deleteDemoSchedule(scheduleId);
    throw new Error("Database not available");
  }
  return db.delete(schedules).where(eq(schedules.id, scheduleId));
}

// ============ 理賠紀錄相關查詢 ============

export async function getClaimRecordsByClientId(clientId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoClaimRecordsByClientId(clientId) : [];
  return db
    .select()
    .from(claimRecords)
    .where(eq(claimRecords.clientId, clientId))
    .orderBy(desc(claimRecords.visitDate));
}

export async function getClaimRecordsByUserId(userId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoClaimRecordsByUserId(userId) : [];

  const clientRows = await db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.userId, userId));
  if (clientRows.length === 0) return [];
  return db
    .select()
    .from(claimRecords)
    .where(
      inArray(
        claimRecords.clientId,
        clientRows.map(client => client.id)
      )
    )
    .orderBy(desc(claimRecords.visitDate));
}

export async function getClaimRecordById(recordId: number) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoClaimRecordById(recordId) : undefined;
  const result = await db
    .select()
    .from(claimRecords)
    .where(eq(claimRecords.id, recordId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createClaimRecord(
  data: typeof claimRecords.$inferInsert
) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return createDemoClaimRecord(data);
    throw new Error("Database not available");
  }
  return db.insert(claimRecords).values(data);
}

export async function updateClaimRecord(
  recordId: number,
  data: Partial<typeof claimRecords.$inferInsert>
) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return updateDemoClaimRecord(recordId, data);
    throw new Error("Database not available");
  }
  return db.update(claimRecords).set(data).where(eq(claimRecords.id, recordId));
}

export async function deleteClaimRecord(recordId: number) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return deleteDemoClaimRecord(recordId);
    throw new Error("Database not available");
  }
  return db.delete(claimRecords).where(eq(claimRecords.id, recordId));
}

// ============ 附件相關查詢 ============

export async function getAttachmentsByEntity(
  entityType: string,
  entityId: number
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.entityType, entityType as any),
        eq(attachments.entityId, entityId)
      )
    );
}

export async function createAttachment(data: typeof attachments.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(attachments).values(data);
}

export async function deleteAttachment(attachmentId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.delete(attachments).where(eq(attachments.id, attachmentId));
}

// ============ 提醒相關查詢 ============

export async function getRemindersByUserId(userId: number, status?: string) {
  const db = await getDb();
  if (!db) return ENV.demoMode ? getDemoRemindersByUserId(userId, status) : [];

  if (status) {
    return db
      .select()
      .from(reminders)
      .where(
        and(eq(reminders.userId, userId), eq(reminders.status, status as any))
      )
      .orderBy(desc(reminders.reminderDate));
  }
  return db
    .select()
    .from(reminders)
    .where(eq(reminders.userId, userId))
    .orderBy(desc(reminders.reminderDate));
}

export async function createReminder(data: typeof reminders.$inferInsert) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return createDemoReminder(data);
    throw new Error("Database not available");
  }
  return db.insert(reminders).values(data);
}

export async function updateReminder(
  reminderId: number,
  data: Partial<typeof reminders.$inferInsert>
) {
  const db = await getDb();
  if (!db) {
    if (ENV.demoMode) return updateDemoReminder(reminderId, data);
    throw new Error("Database not available");
  }
  return db.update(reminders).set(data).where(eq(reminders.id, reminderId));
}

// ============ 行事曆授權相關查詢 ============

export async function getCalendarAuthByUserAndProvider(
  userId: number,
  provider: string
) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(calendarAuthorizations)
    .where(
      and(
        eq(calendarAuthorizations.userId, userId),
        eq(calendarAuthorizations.provider, provider as any)
      )
    )
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createCalendarAuthorization(
  data: typeof calendarAuthorizations.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(calendarAuthorizations).values(data);
}

export async function updateCalendarAuthorization(
  authId: number,
  data: Partial<typeof calendarAuthorizations.$inferInsert>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db
    .update(calendarAuthorizations)
    .set(data)
    .where(eq(calendarAuthorizations.id, authId));
}
