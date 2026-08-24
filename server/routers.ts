import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import {
  ownerProcedure,
  publicProcedure,
  router,
  protectedProcedure,
} from "./_core/trpc";
import { z } from "zod";
import * as db from "./db";
import { TRPCError } from "@trpc/server";
import {
  createLegacyDryRunReceipt,
  readLegacyMappingPreview,
} from "./_core/legacyMapping";
import { clientsRouter } from "./routers/clientsRouter";
import { client360Router } from "./routers/client360Router";
import { interactionsRouter } from "./routers/interactionsRouter";
import { dashboardRouter } from "./routers/dashboardRouter";
import { householdsRouter } from "./routers/householdsRouter";
import {
  MESSAGE_BOOK_CODES,
  applyMessageLibraryImport,
  approveMessageLibraryImport,
  getMessageLibraryGuide,
  getMessageLibraryImport,
  getMessageScript,
  listMessageLibraryGuides,
  listMessageLibraryRules,
  listMessageScripts,
  markMessageScriptUsed,
  previewMessageLibraryImport,
  reviewMessageLibraryRule,
  setMessageScriptFavorite,
} from "./messageLibrary";
import { recommendMessages } from "./messageLibraryRecommendation";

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

  /** Safe formal CRM session projection; never returns an access token. */
  crmSession: publicProcedure.query(({ ctx }) => {
    if (!ctx.crmSession) return null;
    return {
      userId: ctx.crmSession.userId,
      workspaceId: ctx.crmSession.workspaceId,
      role: ctx.crmSession.role,
    } as const;
  }),

  // ============ 摰Ｘ蝞∠? ============
  clients: clientsRouter,
  client360: client360Router,
  interactions: interactionsRouter,
  dashboard: dashboardRouter,
  households: householdsRouter,

  /** Owner-only CRM message library and reviewed import workflow. */
  messageScriptImports: router({
    preview: ownerProcedure.mutation(() => previewMessageLibraryImport()),

    get: ownerProcedure
      .input(z.object({ importRunId: z.string().uuid() }))
      .query(({ input }) => getMessageLibraryImport(input.importRunId)),

    approve: ownerProcedure
      .input(
        z.object({
          importRunId: z.string().uuid(),
          manifestSha256: z.string().regex(/^[0-9a-f]{64}$/),
        })
      )
      .mutation(({ input }) => approveMessageLibraryImport(input)),

    applyImport: ownerProcedure
      .input(z.object({ importRunId: z.string().uuid() }))
      .mutation(({ input }) => applyMessageLibraryImport(input.importRunId)),
  }),

  messageScripts: router({
    list: ownerProcedure
      .input(
        z.object({
          query: z.string().trim().max(80).optional(),
          book: z.enum(MESSAGE_BOOK_CODES).optional(),
          chapter: z.string().trim().max(120).optional(),
          section: z.string().trim().max(120).optional(),
          view: z.enum(["all", "favorites", "recent"]).default("all"),
          limit: z.number().int().min(1).max(60).default(24),
          offset: z.number().int().min(0).default(0),
        })
      )
      .query(({ input }) => listMessageScripts(input)),

    get: ownerProcedure
      .input(z.object({ messageScriptId: z.string().uuid() }))
      .query(({ input }) => getMessageScript(input.messageScriptId)),

    setFavorite: ownerProcedure
      .input(
        z.object({
          messageScriptId: z.string().uuid(),
          isFavorite: z.boolean(),
        })
      )
      .mutation(({ input }) => setMessageScriptFavorite(input)),

    markUsed: ownerProcedure
      .input(z.object({ messageScriptId: z.string().uuid() }))
      .mutation(({ input }) => markMessageScriptUsed(input)),

    recommend: ownerProcedure
      .input(
        z.discriminatedUnion("triggerType", [
          z.object({ triggerType: z.literal("client"), clientId: z.number() }),
          z.object({
            triggerType: z.literal("manual_event"),
            manualEventType: z.enum(["earthquake", "typhoon", "flood", "other"]),
          }),
        ])
      )
      .query(async ({ input }) =>
        recommendMessages(
          input as never,
          (await listMessageLibraryRules()).map(rule => ({
            ruleKey: rule.ruleKey,
            triggerType: rule.triggerType,
            conditions: rule.conditions,
            bookCode: rule.bookCode,
            chapter: rule.chapter,
            section: rule.section,
            priority: rule.priority,
            reasonTemplate: rule.reasonTemplate,
            isActive: rule.isActive,
            reviewedAt: rule.reviewedAt,
          }))
        )
      ),
  }),

  messageLibraryGuides: router({
    list: ownerProcedure.query(() => listMessageLibraryGuides()),

    get: ownerProcedure
      .input(z.object({ guideId: z.string().uuid() }))
      .query(({ input }) => getMessageLibraryGuide(input.guideId)),

    listRules: ownerProcedure.query(() => listMessageLibraryRules()),

    reviewRule: ownerProcedure
      .input(z.object({ ruleId: z.string().uuid(), activate: z.boolean() }))
      .mutation(({ input }) =>
        reviewMessageLibraryRule(input.ruleId, input.activate)
      ),
  }),

  policies: router({
    listByClient: protectedProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input }) => {
        return db.getPoliciesByClientId(input.clientId);
      }),

    listByUser: protectedProcedure.query(async ({ ctx }) => {
      return db.getPoliciesByUserId(ctx.user.id);
    }),

    get: protectedProcedure
      .input(z.object({ policyId: z.number() }))
      .query(async ({ input }) => {
        const policy = await db.getPolicyById(input.policyId);
        if (!policy) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Policy not found",
          });
        }
        return policy;
      }),

    create: protectedProcedure
      .input(
        z.object({
          clientId: z.number(),
          policyType: z.enum(["life", "property"]),
          insuranceCompany: z.string().min(1),
          policyNumber: z.string().min(1),
          mainCoverageType: z.string().min(1),
          additionalCoverages: z.string().optional(),
          term: z.number().optional(),
          paymentFrequency: z.enum([
            "annual",
            "semiannual",
            "quarterly",
            "monthly",
          ]),
          premium: z.string(),
          deathBeneficiary: z.string().optional(),
          policyValue: z.string().optional(),
          issueDate: z.date().optional(),
          expiryDate: z.date().optional(),
          nextPaymentDate: z.date().optional(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { premium, policyValue, ...rest } = input;
        return db.createPolicy({
          ...rest,
          premium: parseFloat(premium) as any,
          policyValue: policyValue
            ? (parseFloat(policyValue) as any)
            : undefined,
        });
      }),

    update: protectedProcedure
      .input(
        z.object({
          policyId: z.number(),
          policyType: z.enum(["life", "property"]).optional(),
          insuranceCompany: z.string().optional(),
          mainCoverageType: z.string().optional(),
          additionalCoverages: z.string().optional(),
          term: z.number().optional(),
          paymentFrequency: z
            .enum(["annual", "semiannual", "quarterly", "monthly"])
            .optional(),
          premium: z.string().optional(),
          deathBeneficiary: z.string().optional(),
          policyValue: z.string().optional(),
          issueDate: z.date().optional(),
          expiryDate: z.date().optional(),
          nextPaymentDate: z.date().optional(),
          status: z
            .enum(["active", "inactive", "lapsed", "expired"])
            .optional(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { policyId, premium, policyValue, ...rest } = input;
        return db.updatePolicy(policyId, {
          ...rest,
          premium: premium ? (parseFloat(premium) as any) : undefined,
          policyValue: policyValue
            ? (parseFloat(policyValue) as any)
            : undefined,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ policyId: z.number() }))
      .mutation(async ({ input }) => {
        return db.deletePolicy(input.policyId);
      }),
  }),

  // ============ 摰嗅滬??蝞∠? ============
  familyRelations: router({
    listByClient: protectedProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input }) => {
        return db.getFamilyRelationsByClientId(input.clientId);
      }),

    listByUser: protectedProcedure.query(async ({ ctx }) => {
      return db.getFamilyRelationsByUserId(ctx.user.id);
    }),

    create: protectedProcedure
      .input(
        z.object({
          primaryClientId: z.number(),
          relatedClientId: z.number(),
          relationship: z.enum([
            "spouse",
            "child",
            "parent",
            "sibling",
            "grandparent",
            "grandchild",
            "other",
          ]),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        return db.createFamilyRelation(input);
      }),

    delete: protectedProcedure
      .input(z.object({ relationId: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteFamilyRelation(input.relationId);
      }),
  }),

  // ============ ??蝞∠? ============
  organizations: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return db.getOrganizationsByUserId(ctx.user.id);
    }),

    create: protectedProcedure
      .input(
        z.object({
          organizationCode: z.string().min(1),
          legalName: z.string().min(1),
          displayName: z.string().min(1),
          status: z.enum(["active", "prospect", "inactive"]),
          industry: z.string().optional(),
          primaryContactClientId: z.number().nullable().optional(),
          memberCount: z.number().int().nonnegative().default(0),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return db.createOrganization({
          ...input,
          userId: ctx.user.id,
          primaryContactClientId: input.primaryContactClientId ?? null,
          primaryContactName: null,
          industry: input.industry ?? null,
          notes: input.notes ?? null,
        });
      }),
  }),

  enterprisePolicies: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return db.getEnterprisePoliciesByUserId(ctx.user.id);
    }),

    create: protectedProcedure
      .input(
        z.object({
          organizationId: z.number(),
          policyNumber: z.string().min(1),
          insurer: z.string().min(1),
          status: z.enum(["active", "renewal_due", "expired"]),
          coverage: z.string().min(1),
          memberCount: z.number().int().nonnegative(),
          premium: z.string().min(1),
          renewalDate: z.string().min(1),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return db.createEnterprisePolicy({ ...input, userId: ctx.user.id });
      }),
  }),

  legacyMapping: router({
    preview: protectedProcedure.query(async () => {
      try {
        return await readLegacyMappingPreview();
      } catch (error) {
        console.error("[LegacyMapping] Failed to read preview:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Mapping preview is unavailable",
        });
      }
    }),

    dryRun: protectedProcedure
      .input(
        z.object({
          selectedTables: z.array(z.string().min(1)).min(1),
          confirmReadOnly: z.literal(true),
        })
      )
      .mutation(async ({ input }) => {
        try {
          return await createLegacyDryRunReceipt(input.selectedTables);
        } catch (error) {
          console.error(
            "[LegacyMapping] Failed to create dry-run receipt:",
            error
          );
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Dry-run preview is unavailable",
          });
        }
      }),
  }),

  schedules: router({
    listByUser: protectedProcedure.query(async ({ ctx }) => {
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
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Schedule not found",
          });
        }
        return schedule;
      }),

    create: protectedProcedure
      .input(
        z.object({
          clientId: z.number(),
          title: z.string().min(1),
          description: z.string().optional(),
          startTime: z.date(),
          endTime: z.date().optional(),
          scheduleType: z
            .enum(["meeting", "call", "visit", "review", "other"])
            .optional(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return db.createSchedule({
          ...input,
          userId: ctx.user.id,
          status: "scheduled",
        });
      }),

    update: protectedProcedure
      .input(
        z.object({
          scheduleId: z.number(),
          title: z.string().optional(),
          description: z.string().optional(),
          startTime: z.date().optional(),
          endTime: z.date().optional(),
          scheduleType: z
            .enum(["meeting", "call", "visit", "review", "other"])
            .optional(),
          status: z.enum(["scheduled", "completed", "cancelled"]).optional(),
          notes: z.string().optional(),
        })
      )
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

  // ============ ??蝝?恣??============
  claimRecords: router({
    listByUser: protectedProcedure.query(async ({ ctx }) => {
      return db.getClaimRecordsByUserId(ctx.user.id);
    }),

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
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Claim record not found",
          });
        }
        return record;
      }),

    create: protectedProcedure
      .input(
        z.object({
          clientId: z.number(),
          policyId: z.number().optional(),
          visitDate: z.date(),
          diseaseName: z.string().optional(),
          surgeryName: z.string().optional(),
          medicalExpense: z.string().optional(),
          hospital: z.string().optional(),
          claimAmount: z.string().optional(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { medicalExpense, claimAmount, ...rest } = input;
        return db.createClaimRecord({
          ...rest,
          medicalExpense: medicalExpense
            ? (parseFloat(medicalExpense) as any)
            : undefined,
          claimAmount: claimAmount
            ? (parseFloat(claimAmount) as any)
            : undefined,
        });
      }),

    update: protectedProcedure
      .input(
        z.object({
          recordId: z.number(),
          visitDate: z.date().optional(),
          diseaseName: z.string().optional(),
          surgeryName: z.string().optional(),
          medicalExpense: z.string().optional(),
          hospital: z.string().optional(),
          claimAmount: z.string().optional(),
          claimStatus: z
            .enum(["pending", "approved", "rejected", "paid"])
            .optional(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { recordId, medicalExpense, claimAmount, ...rest } = input;
        return db.updateClaimRecord(recordId, {
          ...rest,
          medicalExpense: medicalExpense
            ? (parseFloat(medicalExpense) as any)
            : undefined,
          claimAmount: claimAmount
            ? (parseFloat(claimAmount) as any)
            : undefined,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ recordId: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteClaimRecord(input.recordId);
      }),
  }),

  // ============ ?辣蝞∠? ============
  attachments: router({
    listByEntity: protectedProcedure
      .input(
        z.object({
          entityType: z.enum(["policy", "claimRecord"]),
          entityId: z.number(),
        })
      )
      .query(async ({ input }) => {
        return db.getAttachmentsByEntity(input.entityType, input.entityId);
      }),

    create: protectedProcedure
      .input(
        z.object({
          entityType: z.enum(["policy", "claimRecord"]),
          entityId: z.number(),
          fileName: z.string(),
          fileUrl: z.string(),
          fileKey: z.string(),
          mimeType: z.string().optional(),
          fileSize: z.number().optional(),
        })
      )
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

  // ============ ??蝞∠? ============
  reminders: router({
    listByUser: protectedProcedure
      .input(z.object({ status: z.string().optional() }))
      .query(async ({ ctx, input }) => {
        return db.getRemindersByUserId(ctx.user.id, input.status);
      }),

    create: protectedProcedure
      .input(
        z.object({
          reminderType: z.enum([
            "policy_expiry",
            "premium_payment",
            "schedule",
          ]),
          entityType: z.enum(["policy", "schedule"]),
          entityId: z.number(),
          title: z.string(),
          description: z.string().optional(),
          reminderDate: z.date(),
          notificationMethod: z.enum(["email", "inApp"]).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return db.createReminder({
          ...input,
          userId: ctx.user.id,
          status: "pending",
          notificationMethod: input.notificationMethod || "inApp",
        });
      }),

    updateStatus: protectedProcedure
      .input(
        z.object({
          reminderId: z.number(),
          status: z.enum(["pending", "sent", "dismissed"]),
        })
      )
      .mutation(async ({ input }) => {
        return db.updateReminder(input.reminderId, {
          status: input.status,
          sentAt: input.status === "sent" ? new Date() : undefined,
        });
      }),
  }),

  // ============ 銵???甈恣??============
  calendarAuthorizations: router({
    get: protectedProcedure
      .input(z.object({ provider: z.enum(["google", "outlook"]) }))
      .query(async ({ ctx, input }) => {
        return db.getCalendarAuthByUserAndProvider(ctx.user.id, input.provider);
      }),

    create: protectedProcedure
      .input(
        z.object({
          provider: z.enum(["google", "outlook"]),
          accessToken: z.string(),
          refreshToken: z.string().optional(),
          tokenExpiry: z.date().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return db.createCalendarAuthorization({
          ...input,
          userId: ctx.user.id,
          isActive: true,
        });
      }),

    update: protectedProcedure
      .input(
        z.object({
          authId: z.number(),
          accessToken: z.string().optional(),
          refreshToken: z.string().optional(),
          tokenExpiry: z.date().optional(),
          isActive: z.boolean().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { authId, ...rest } = input;
        return db.updateCalendarAuthorization(authId, rest);
      }),
  }),
});

export type AppRouter = typeof appRouter;
