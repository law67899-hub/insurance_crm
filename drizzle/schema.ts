import { 
  int, 
  mysqlEnum, 
  mysqlTable, 
  text, 
  timestamp, 
  varchar,
  decimal,
  date,
  boolean,
  longtext,
  json
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * 客戶基本資料表
 */
export const clients = mysqlTable("clients", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(), // 業務員 ID
  name: varchar("name", { length: 100 }).notNull(),
  phone: varchar("phone", { length: 20 }),
  email: varchar("email", { length: 320 }),
  address: text("address"),
  birthDate: date("birthDate"),
  idNumber: varchar("idNumber", { length: 50 }), // 身分證字號
  
  // 職業與財務資訊
  occupation: varchar("occupation", { length: 100 }),
  company: varchar("company", { length: 100 }),
  annualIncome: decimal("annualIncome", { precision: 12, scale: 2 }),
  
  // 興趣與愛好
  interests: text("interests"),
  
  // 健康狀況
  healthStatus: text("healthStatus"),
  existingDiseases: text("existingDiseases"), // 既有疾病
  allergies: text("allergies"), // 過敏史
  
  // 其他備註
  notes: longtext("notes"),
  
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Client = typeof clients.$inferSelect;
export type InsertClient = typeof clients.$inferInsert;

/**
 * 家庭成員關係表
 */
export const familyRelations = mysqlTable("familyRelations", {
  id: int("id").autoincrement().primaryKey(),
  primaryClientId: int("primaryClientId").notNull(), // 主客戶 ID
  relatedClientId: int("relatedClientId").notNull(), // 相關客戶 ID
  relationship: mysqlEnum("relationship", [
    "spouse", // 配偶
    "child", // 子女
    "parent", // 父母
    "sibling", // 兄弟姐妹
    "grandparent", // 祖父母
    "grandchild", // 孫子女
    "other" // 其他
  ]).notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type FamilyRelation = typeof familyRelations.$inferSelect;
export type InsertFamilyRelation = typeof familyRelations.$inferInsert;

/**
 * 保單表
 */
export const policies = mysqlTable("policies", {
  id: int("id").autoincrement().primaryKey(),
  clientId: int("clientId").notNull(), // 客戶 ID
  policyType: mysqlEnum("policyType", ["life", "property"]).notNull(), // 壽險或產險
  insuranceCompany: varchar("insuranceCompany", { length: 100 }).notNull(),
  policyNumber: varchar("policyNumber", { length: 100 }).notNull().unique(),
  
  // 主約與附約
  mainCoverageType: varchar("mainCoverageType", { length: 100 }).notNull(), // 主約險種
  additionalCoverages: text("additionalCoverages"), // 附約險種（JSON 格式）
  
  // 繳費相關
  term: int("term"), // 年期
  paymentFrequency: mysqlEnum("paymentFrequency", [
    "annual", // 年繳
    "semiannual", // 半年繳
    "quarterly", // 季繳
    "monthly" // 月繳
  ]).notNull(),
  premium: decimal("premium", { precision: 12, scale: 2 }).notNull(), // 保費
  
  // 受益人與保單價值
  deathBeneficiary: varchar("deathBeneficiary", { length: 200 }), // 身故受益人
  policyValue: decimal("policyValue", { precision: 12, scale: 2 }), // 保單價值金
  
  // 重要日期
  issueDate: date("issueDate"),
  expiryDate: date("expiryDate"), // 到期日（主要用於產險）
  nextPaymentDate: date("nextPaymentDate"), // 下次繳費日
  
  status: mysqlEnum("status", [
    "active", // 有效
    "inactive", // 失效
    "lapsed", // 中止
    "expired" // 已到期
  ]).default("active").notNull(),
  
  notes: longtext("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Policy = typeof policies.$inferSelect;
export type InsertPolicy = typeof policies.$inferInsert;

/**
 * 理賠紀錄表
 */
export const claimRecords = mysqlTable("claimRecords", {
  id: int("id").autoincrement().primaryKey(),
  clientId: int("clientId").notNull(),
  policyId: int("policyId"), // 相關保單（可選）
  
  visitDate: date("visitDate").notNull(), // 就診日期
  diseaseName: varchar("diseaseName", { length: 200 }), // 疾病名稱
  surgeryName: varchar("surgeryName", { length: 200 }), // 手術名稱
  medicalExpense: decimal("medicalExpense", { precision: 12, scale: 2 }), // 醫療花費
  hospital: varchar("hospital", { length: 200 }), // 醫療機構
  
  claimAmount: decimal("claimAmount", { precision: 12, scale: 2 }), // 理賠金額
  claimStatus: mysqlEnum("claimStatus", [
    "pending", // 待審核
    "approved", // 已核准
    "rejected", // 已拒賠
    "paid" // 已給付
  ]).default("pending").notNull(),
  
  notes: longtext("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ClaimRecord = typeof claimRecords.$inferSelect;
export type InsertClaimRecord = typeof claimRecords.$inferInsert;

/**
 * 附件表（用於保單與理賠紀錄）
 */
export const attachments = mysqlTable("attachments", {
  id: int("id").autoincrement().primaryKey(),
  
  // 關聯對象
  entityType: mysqlEnum("entityType", [
    "policy", // 保單
    "claimRecord" // 理賠紀錄
  ]).notNull(),
  entityId: int("entityId").notNull(), // 關聯的保單或理賠紀錄 ID
  
  // 文件資訊
  fileName: varchar("fileName", { length: 255 }).notNull(),
  fileUrl: text("fileUrl").notNull(), // S3 URL
  fileKey: text("fileKey").notNull(), // S3 file key
  mimeType: varchar("mimeType", { length: 100 }),
  fileSize: int("fileSize"), // 文件大小（字節）
  
  uploadedBy: int("uploadedBy").notNull(), // 上傳者 ID
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Attachment = typeof attachments.$inferSelect;
export type InsertAttachment = typeof attachments.$inferInsert;

/**
 * 客戶排程表
 */
export const schedules = mysqlTable("schedules", {
  id: int("id").autoincrement().primaryKey(),
  clientId: int("clientId").notNull(),
  userId: int("userId").notNull(), // 業務員 ID
  
  title: varchar("title", { length: 200 }).notNull(),
  description: longtext("description"),
  
  // 時間
  startTime: timestamp("startTime").notNull(),
  endTime: timestamp("endTime"),
  
  // 類型
  scheduleType: mysqlEnum("scheduleType", [
    "meeting", // 面談
    "call", // 電話
    "visit", // 拜訪
    "review", // 保單校正
    "other" // 其他
  ]).default("meeting").notNull(),
  
  // 狀態
  status: mysqlEnum("status", [
    "scheduled", // 已排程
    "completed", // 已完成
    "cancelled" // 已取消
  ]).default("scheduled").notNull(),
  
  // 行事曆同步
  googleCalendarEventId: varchar("googleCalendarEventId", { length: 255 }),
  outlookCalendarEventId: varchar("outlookCalendarEventId", { length: 255 }),
  
  notes: longtext("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Schedule = typeof schedules.$inferSelect;
export type InsertSchedule = typeof schedules.$inferInsert;

/**
 * 提醒表
 */
export const reminders = mysqlTable("reminders", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(), // 業務員 ID
  
  // 關聯對象
  reminderType: mysqlEnum("reminderType", [
    "policy_expiry", // 產險到期提醒
    "premium_payment", // 壽險繳費提醒
    "schedule" // 排程提醒
  ]).notNull(),
  
  entityType: mysqlEnum("entityType", [
    "policy",
    "schedule"
  ]).notNull(),
  entityId: int("entityId").notNull(),
  
  // 提醒內容
  title: varchar("title", { length: 200 }).notNull(),
  description: longtext("description"),
  reminderDate: date("reminderDate").notNull(), // 提醒日期
  
  // 狀態
  status: mysqlEnum("status", [
    "pending", // 待提醒
    "sent", // 已發送
    "dismissed" // 已忽略
  ]).default("pending").notNull(),
  
  // 通知方式
  notificationMethod: mysqlEnum("notificationMethod", [
    "email", // 電子郵件
    "inApp" // 應用內通知
  ]).default("inApp").notNull(),
  
  sentAt: timestamp("sentAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Reminder = typeof reminders.$inferSelect;
export type InsertReminder = typeof reminders.$inferInsert;

/**
 * 行事曆授權表（用於儲存 Google Calendar 與 Outlook 授權資訊）
 */
export const calendarAuthorizations = mysqlTable("calendarAuthorizations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  
  provider: mysqlEnum("provider", [
    "google",
    "outlook"
  ]).notNull(),
  
  // OAuth 令牌
  accessToken: text("accessToken").notNull(),
  refreshToken: text("refreshToken"),
  tokenExpiry: timestamp("tokenExpiry"),
  
  // 授權狀態
  isActive: boolean("isActive").default(true).notNull(),
  
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type CalendarAuthorization = typeof calendarAuthorizations.$inferSelect;
export type InsertCalendarAuthorization = typeof calendarAuthorizations.$inferInsert;
