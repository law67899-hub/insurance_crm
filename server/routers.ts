import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router, protectedProcedure } from "./_core/trpc";
import { z } from "zod";
import * as db from "./db";
import { TRPCError } from "@trpc/server";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // ============ 客戶管理 ============
  clients: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return db.getClientsByUserId(ctx.user.id);
    }),

    get: protectedProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input }) => {
        const client = await db.getClientById(input.clientId);
        if (!client) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Client not found" });
        }
        return client;
      }),

    create: protectedProcedure
      .input(z.object({
        name: z.string().min(1),
        phone: z.string().optional(),
        email: z.string().email().optional(),
        address: z.string().optional(),
        birthDate: z.date().optional(),
        idNumber: z.string().optional(),
        occupation: z.string().optional(),
        company: z.string().optional(),
        annualIncome: z.string().optional(),
        interests: z.string().optional(),
        healthStatus: z.string().optional(),
        existingDiseases: z.string().optional(),
        allergies: z.string().optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const { annualIncome, ...rest } = input;
        return db.createClient({
          userId: ctx.user.id,
          ...rest,
          annualIncome: annualIncome ? (parseFloat(annualIncome) as any) : undefined,
        });
      }),

    update: protectedProcedure
      .input(z.object({
        clientId: z.number(),
        name: z.string().optional(),
        phone: z.string().optional(),
        email: z.string().optional(),
        address: z.string().optional(),
        birthDate: z.date().optional(),
        idNumber: z.string().optional(),
        occupation: z.string().optional(),
        company: z.string().optional(),
        annualIncome: z.string().optional(),
        interests: z.string().optional(),
        healthStatus: z.string().optional(),
        existingDiseases: z.string().optional(),
        allergies: z.string().optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { clientId, annualIncome, ...rest } = input;
        return db.updateClient(clientId, {
          ...rest,
          annualIncome: annualIncome ? (parseFloat(annualIncome) as any) : undefined,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ clientId: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteClient(input.clientId);
      }),
  }),

  // ============ 保單管理 ============
  policies: router({
    listByClient: protectedProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input }) => {
        return db.getPoliciesByClientId(input.clientId);
      }),

    listByUser: protectedProcedure
      .query(async ({ ctx }) => {
        return db.getPoliciesByUserId(ctx.user.id);
      }),

    get: protectedProcedure
      .input(z.object({ policyId: z.number() }))
      .query(async ({ input }) => {
        const policy = await db.getPolicyById(input.policyId);
        if (!policy) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Policy not found" });
        }
        return policy;
      }),

    create: protectedProcedure
      .input(z.object({
        clientId: z.number(),
        policyType: z.enum(["life", "property"]),
        insuranceCompany: z.string().min(1),
        policyNumber: z.string().min(1),
        mainCoverageType: z.string().min(1),
        additionalCoverages: z.string().optional(),
        term: z.number().optional(),
        paymentFrequency: z.enum(["annual", "semiannual", "quarterly", "monthly"]),
        premium: z.string(),
        deathBeneficiary: z.string().optional(),
        policyValue: z.string().optional(),
        issueDate: z.date().optional(),
        expiryDate: z.date().optional(),
        nextPaymentDate: z.date().optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { premium, policyValue, ...rest } = input;
        return db.createPolicy({
          ...rest,
          premium: parseFloat(premium) as any,
          policyValue: policyValue ? (parseFloat(policyValue) as any) : undefined,
        });
      }),

    update: protectedProcedure
      .input(z.object({
        policyId: z.number(),
        policyType: z.enum(["life", "property"]).optional(),
        insuranceCompany: z.string().optional(),
        mainCoverageType: z.string().optional(),
        additionalCoverages: z.string().optional(),
        term: z.number().optional(),
        paymentFrequency: z.enum(["annual", "semiannual", "quarterly", "monthly"]).optional(),
        premium: z.string().optional(),
        deathBeneficiary: z.string().optional(),
        policyValue: z.string().optional(),
        issueDate: z.date().optional(),
        expiryDate: z.date().optional(),
        nextPaymentDate: z.date().optional(),
        status: z.enum(["active", "inactive", "lapsed", "expired"]).optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { policyId, premium, policyValue, ...rest } = input;
        return db.updatePolicy(policyId, {
          ...rest,
          premium: premium ? (parseFloat(premium) as any) : undefined,
          policyValue: policyValue ? (parseFloat(policyValue) as any) : undefined,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ policyId: z.number() }))
      .mutation(async ({ input }) => {
        return db.deletePolicy(input.policyId);
      }),
  }),

  // ============ 家庭關係管理 ============
  familyRelations: router({
    listByClient: protectedProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input }) => {
        return db.getFamilyRelationsByClientId(input.clientId);
      }),

    create: protectedProcedure
      .input(z.object({
        primaryClientId: z.number(),
        relatedClientId: z.number(),
        relationship: z.enum(["spouse", "child", "parent", "sibling", "grandparent", "grandchild", "other"]),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        return db.createFamilyRelation(input);
      }),

    delete: protectedProcedure
      .input(z.object({ relationId: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteFamilyRelation(input.relationId);
      }),
  }),

  // ============ 排程管理 ============
  schedules: router({
    listByUser: protectedProcedure
      .query(async ({ ctx }) => {
        return db.getSchedulesByUserId(ctx.user.id);
      }),

    listByClient: protectedProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input }) => {
        return db.getSchedulesByClientId(input.clientId);
      }),

    get: protectedProcedure
      .input(z.object({ scheduleId: z.number() }))
      .query(async ({ input }) => {
        const schedule = await db.getScheduleById(input.scheduleId);
        if (!schedule) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Schedule not found" });
        }
        return schedule;
      }),

    create: protectedProcedure
      .input(z.object({
        clientId: z.number(),
        title: z.string().min(1),
        description: z.string().optional(),
        startTime: z.date(),
        endTime: z.date().optional(),
        scheduleType: z.enum(["meeting", "call", "visit", "review", "other"]).optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        return db.createSchedule({
          ...input,
          userId: ctx.user.id,
          status: "scheduled",
        });
      }),

    update: protectedProcedure
      .input(z.object({
        scheduleId: z.number(),
        title: z.string().optional(),
        description: z.string().optional(),
        startTime: z.date().optional(),
        endTime: z.date().optional(),
        scheduleType: z.enum(["meeting", "call", "visit", "review", "other"]).optional(),
        status: z.enum(["scheduled", "completed", "cancelled"]).optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { scheduleId, ...rest } = input;
        return db.updateSchedule(scheduleId, rest);
      }),

    delete: protectedProcedure
      .input(z.object({ scheduleId: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteSchedule(input.scheduleId);
      }),
  }),

  // ============ 理賠紀錄管理 ============
  claimRecords: router({
    listByClient: protectedProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input }) => {
        return db.getClaimRecordsByClientId(input.clientId);
      }),

    get: protectedProcedure
      .input(z.object({ recordId: z.number() }))
      .query(async ({ input }) => {
        const record = await db.getClaimRecordById(input.recordId);
        if (!record) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Claim record not found" });
        }
        return record;
      }),

    create: protectedProcedure
      .input(z.object({
        clientId: z.number(),
        policyId: z.number().optional(),
        visitDate: z.date(),
        diseaseName: z.string().optional(),
        surgeryName: z.string().optional(),
        medicalExpense: z.string().optional(),
        hospital: z.string().optional(),
        claimAmount: z.string().optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { medicalExpense, claimAmount, ...rest } = input;
        return db.createClaimRecord({
          ...rest,
          medicalExpense: medicalExpense ? (parseFloat(medicalExpense) as any) : undefined,
          claimAmount: claimAmount ? (parseFloat(claimAmount) as any) : undefined,
        });
      }),

    update: protectedProcedure
      .input(z.object({
        recordId: z.number(),
        visitDate: z.date().optional(),
        diseaseName: z.string().optional(),
        surgeryName: z.string().optional(),
        medicalExpense: z.string().optional(),
        hospital: z.string().optional(),
        claimAmount: z.string().optional(),
        claimStatus: z.enum(["pending", "approved", "rejected", "paid"]).optional(),
        notes: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { recordId, medicalExpense, claimAmount, ...rest } = input;
        return db.updateClaimRecord(recordId, {
          ...rest,
          medicalExpense: medicalExpense ? (parseFloat(medicalExpense) as any) : undefined,
          claimAmount: claimAmount ? (parseFloat(claimAmount) as any) : undefined,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ recordId: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteClaimRecord(input.recordId);
      }),
  }),

  // ============ 附件管理 ============
  attachments: router({
    listByEntity: protectedProcedure
      .input(z.object({
        entityType: z.enum(["policy", "claimRecord"]),
        entityId: z.number(),
      }))
      .query(async ({ input }) => {
        return db.getAttachmentsByEntity(input.entityType, input.entityId);
      }),

    create: protectedProcedure
      .input(z.object({
        entityType: z.enum(["policy", "claimRecord"]),
        entityId: z.number(),
        fileName: z.string(),
        fileUrl: z.string(),
        fileKey: z.string(),
        mimeType: z.string().optional(),
        fileSize: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        return db.createAttachment({
          ...input,
          uploadedBy: ctx.user.id,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ attachmentId: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteAttachment(input.attachmentId);
      }),
  }),

  // ============ 提醒管理 ============
  reminders: router({
    listByUser: protectedProcedure
      .input(z.object({ status: z.string().optional() }))
      .query(async ({ ctx, input }) => {
        return db.getRemindersByUserId(ctx.user.id, input.status);
      }),

    create: protectedProcedure
      .input(z.object({
        reminderType: z.enum(["policy_expiry", "premium_payment", "schedule"]),
        entityType: z.enum(["policy", "schedule"]),
        entityId: z.number(),
        title: z.string(),
        description: z.string().optional(),
        reminderDate: z.date(),
        notificationMethod: z.enum(["email", "inApp"]).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        return db.createReminder({
          ...input,
          userId: ctx.user.id,
          status: "pending",
          notificationMethod: input.notificationMethod || "inApp",
        });
      }),

    updateStatus: protectedProcedure
      .input(z.object({
        reminderId: z.number(),
        status: z.enum(["pending", "sent", "dismissed"]),
      }))
      .mutation(async ({ input }) => {
        return db.updateReminder(input.reminderId, {
          status: input.status,
          sentAt: input.status === "sent" ? new Date() : undefined,
        });
      }),
  }),

  // ============ 行事曆授權管理 ============
  calendarAuthorizations: router({
    get: protectedProcedure
      .input(z.object({ provider: z.enum(["google", "outlook"]) }))
      .query(async ({ ctx, input }) => {
        return db.getCalendarAuthByUserAndProvider(ctx.user.id, input.provider);
      }),

    create: protectedProcedure
      .input(z.object({
        provider: z.enum(["google", "outlook"]),
        accessToken: z.string(),
        refreshToken: z.string().optional(),
        tokenExpiry: z.date().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        return db.createCalendarAuthorization({
          ...input,
          userId: ctx.user.id,
          isActive: true,
        });
      }),

    update: protectedProcedure
      .input(z.object({
        authId: z.number(),
        accessToken: z.string().optional(),
        refreshToken: z.string().optional(),
        tokenExpiry: z.date().optional(),
        isActive: z.boolean().optional(),
      }))
      .mutation(async ({ input }) => {
        const { authId, ...rest } = input;
        return db.updateCalendarAuthorization(authId, rest);
      }),
  }),
});

export type AppRouter = typeof appRouter;
