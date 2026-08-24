export const RECOMMENDATION_RULE_VERSION = 1;
export type RecommendationContext = { triggerType: "client" | "reminder" | "schedule" | "claim" | "organization" | "manual_event"; birthdayWithinDays?: number; clientStatus?: "prospect" | "active" | "inactive" | "archived"; genderConfirmed?: "female" | "male" | "other"; reminderType?: "policy_expiry" | "premium_payment" | "schedule"; scheduleType?: "meeting" | "call" | "visit" | "review" | "other"; claimStage?: string; organizationContext?: true; manualEventType?: "earthquake" | "typhoon" | "flood" | "other" };
export type RecommendationMatch = { bookCode: "A1"|"A2"|"A3"|"A4"|"A5"|"A6"|"A7"|"A8"|"A9"; reasonCode: string; reason: string; priority: number };
export type StoredRecommendationRule = { ruleKey: string; triggerType: string; conditions: unknown; bookCode: RecommendationMatch["bookCode"]; chapter?: string | null; section?: string | null; priority: number; reasonTemplate: string; isActive: boolean; reviewedAt?: string | null };
const CONDITION_FIELDS = new Set(["birthdayWithinDays", "clientStatus", "genderConfirmed", "reminderType", "scheduleType", "claimStage", "organizationContext", "manualEventType"]);
const CONDITION_TYPES: Record<string, "number" | "string" | "boolean"> = { birthdayWithinDays: "number", clientStatus: "string", genderConfirmed: "string", reminderType: "string", scheduleType: "string", claimStage: "string", organizationContext: "boolean", manualEventType: "string" };
function matchesConditions(conditions: unknown, context: RecommendationContext) {
  if (!conditions || typeof conditions !== "object") return false;
  const root = conditions as Record<string, unknown>;
  if (root.version !== 1 || !Array.isArray(root.all) || Object.keys(root).some((key) => key !== "version" && key !== "all")) return false;
  return root.all.every((candidate) => {
    if (!candidate || typeof candidate !== "object") return false;
    const predicate = candidate as Record<string, unknown>;
    const field = predicate.field;
    const op = predicate.op;
    if (Object.keys(predicate).some((key) => !["field", "op", "value"].includes(key))) return false;
    if (typeof field !== "string" || !CONDITION_FIELDS.has(field) || !["eq", "lte", "in", "present"].includes(String(op))) return false;
    const value = context[field as keyof RecommendationContext];
    if (op === "present") return value !== undefined && value !== null;
    const expectedType = CONDITION_TYPES[field];
    if (op === "eq") return typeof predicate.value === expectedType && value === predicate.value;
    if (op === "lte") return expectedType === "number" && typeof value === "number" && typeof predicate.value === "number" && value <= predicate.value;
    return Array.isArray(predicate.value) && predicate.value.length > 0 && predicate.value.every((item) => typeof item === expectedType) && predicate.value.includes(value);
  });
}
export function mergeRecommendationRules(builtIn: RecommendationMatch[], stored: StoredRecommendationRule[], context?: RecommendationContext) {
  const reviewed = context ? stored.filter((rule) => rule.isActive && Boolean(rule.reviewedAt) && rule.triggerType === context.triggerType && matchesConditions(rule.conditions, context)) : [];
  return [...builtIn, ...reviewed.map((rule) => ({ bookCode: rule.bookCode, reasonCode: rule.ruleKey, reason: rule.reasonTemplate, priority: rule.priority }))];
}
export function recommendMessages(context: RecommendationContext, storedRules: StoredRecommendationRule[] = []): RecommendationMatch[] {
  const result: RecommendationMatch[] = [];
  if (context.triggerType === "client" && context.birthdayWithinDays !== undefined && context.birthdayWithinDays >= 0 && context.birthdayWithinDays <= 7) result.push({ bookCode: "A2", reasonCode: "birthday_soon", reason: "已確認客戶生日接近", priority: 10 });
  if (context.triggerType === "client" && context.clientStatus === "prospect") result.push({ bookCode: "A7", reasonCode: "prospect_follow_up", reason: "客戶狀態為潛在客戶", priority: 20 });
  if (context.triggerType === "client" && context.genderConfirmed === "female") result.push({ bookCode: "A9", reasonCode: "confirmed_female", reason: "已確認女性客戶情境", priority: 30 });
  if (context.triggerType === "reminder" && context.reminderType) result.push({ bookCode: "A4", reasonCode: context.reminderType, reason: "保單服務提醒情境", priority: 10 });
  if (context.triggerType === "schedule" && context.scheduleType === "review") result.push({ bookCode: "A4", reasonCode: "review_schedule", reason: "保單檢視排程情境", priority: 10 });
  if (context.triggerType === "organization" && context.organizationContext) result.push({ bookCode: "A8", reasonCode: "organization_context", reason: "已確認企業情境", priority: 10 });
  if (context.triggerType === "manual_event" && context.manualEventType) result.push({ bookCode: "A5", reasonCode: `manual_${context.manualEventType}`, reason: "使用者已選擇實際事件", priority: 5 });
  return mergeRecommendationRules(result, storedRules, context).filter((item) => item.bookCode).sort((a,b) => a.priority - b.priority || a.reasonCode.localeCompare(b.reasonCode)).slice(0, 5);
}
