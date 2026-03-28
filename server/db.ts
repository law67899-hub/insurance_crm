import { eq, and, desc, sql } from "drizzle-orm";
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
  calendarAuthorizations
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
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
      values.role = 'admin';
      updateSet.role = 'admin';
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

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ============ 客戶相關查詢 ============

export async function getClientsByUserId(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(clients).where(eq(clients.userId, userId));
}

export async function getClientById(clientId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createClient(data: typeof clients.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(clients).values(data);
  return result;
}

export async function updateClient(clientId: number, data: Partial<typeof clients.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.update(clients).set(data).where(eq(clients.id, clientId));
}

export async function deleteClient(clientId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.delete(clients).where(eq(clients.id, clientId));
}

// ============ 保單相關查詢 ============

export async function getPoliciesByClientId(clientId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(policies).where(eq(policies.clientId, clientId));
}

export async function getPoliciesByUserId(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(policies)
    .innerJoin(clients, eq(policies.clientId, clients.id))
    .where(eq(clients.userId, userId));
}

export async function getPolicyById(policyId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(policies).where(eq(policies.id, policyId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createPolicy(data: typeof policies.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(policies).values(data);
  return result;
}

export async function updatePolicy(policyId: number, data: Partial<typeof policies.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.update(policies).set(data).where(eq(policies.id, policyId));
}

export async function deletePolicy(policyId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.delete(policies).where(eq(policies.id, policyId));
}

// ============ 家庭關係相關查詢 ============

export async function getFamilyRelationsByClientId(clientId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(familyRelations)
    .where(eq(familyRelations.primaryClientId, clientId));
}

export async function createFamilyRelation(data: typeof familyRelations.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(familyRelations).values(data);
}

export async function deleteFamilyRelation(relationId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.delete(familyRelations).where(eq(familyRelations.id, relationId));
}

// ============ 排程相關查詢 ============

export async function getSchedulesByUserId(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schedules)
    .where(eq(schedules.userId, userId))
    .orderBy(desc(schedules.startTime));
}

export async function getSchedulesByClientId(clientId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schedules)
    .where(eq(schedules.clientId, clientId))
    .orderBy(desc(schedules.startTime));
}

export async function getScheduleById(scheduleId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(schedules).where(eq(schedules.id, scheduleId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createSchedule(data: typeof schedules.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(schedules).values(data);
}

export async function updateSchedule(scheduleId: number, data: Partial<typeof schedules.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.update(schedules).set(data).where(eq(schedules.id, scheduleId));
}

export async function deleteSchedule(scheduleId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.delete(schedules).where(eq(schedules.id, scheduleId));
}

// ============ 理賠紀錄相關查詢 ============

export async function getClaimRecordsByClientId(clientId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(claimRecords)
    .where(eq(claimRecords.clientId, clientId))
    .orderBy(desc(claimRecords.visitDate));
}

export async function getClaimRecordById(recordId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(claimRecords).where(eq(claimRecords.id, recordId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createClaimRecord(data: typeof claimRecords.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(claimRecords).values(data);
}

export async function updateClaimRecord(recordId: number, data: Partial<typeof claimRecords.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.update(claimRecords).set(data).where(eq(claimRecords.id, recordId));
}

export async function deleteClaimRecord(recordId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.delete(claimRecords).where(eq(claimRecords.id, recordId));
}

// ============ 附件相關查詢 ============

export async function getAttachmentsByEntity(entityType: string, entityId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(attachments)
    .where(and(
      eq(attachments.entityType, entityType as any),
      eq(attachments.entityId, entityId)
    ));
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
  if (!db) return [];
  
  if (status) {
    return db.select().from(reminders)
      .where(and(
        eq(reminders.userId, userId),
        eq(reminders.status, status as any)
      ))
      .orderBy(desc(reminders.reminderDate));
  }
  return db.select().from(reminders)
    .where(eq(reminders.userId, userId))
    .orderBy(desc(reminders.reminderDate));
}

export async function createReminder(data: typeof reminders.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(reminders).values(data);
}

export async function updateReminder(reminderId: number, data: Partial<typeof reminders.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.update(reminders).set(data).where(eq(reminders.id, reminderId));
}

// ============ 行事曆授權相關查詢 ============

export async function getCalendarAuthByUserAndProvider(userId: number, provider: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(calendarAuthorizations)
    .where(and(
      eq(calendarAuthorizations.userId, userId),
      eq(calendarAuthorizations.provider, provider as any)
    ))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createCalendarAuthorization(data: typeof calendarAuthorizations.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.insert(calendarAuthorizations).values(data);
}

export async function updateCalendarAuthorization(authId: number, data: Partial<typeof calendarAuthorizations.$inferInsert>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.update(calendarAuthorizations).set(data).where(eq(calendarAuthorizations.id, authId));
}
