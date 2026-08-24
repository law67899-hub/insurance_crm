import React, { useState } from "react";
export type RecommendationTrigger = { triggerType: "manual_event" } | { triggerType: "reminder"; reminderId: number | string } | { triggerType: "schedule"; scheduleId: number | string };
export function RecommendationDialog({ trigger, onLoad }: { trigger: RecommendationTrigger; onLoad?: (trigger: RecommendationTrigger & { manualEventType?: "earthquake" | "typhoon" | "flood" | "other" }) => void }) {
  const [event, setEvent] = useState<"" | "earthquake" | "typhoon" | "flood" | "other">("");
  const manual = trigger.triggerType === "manual_event";
  return <div role="dialog" className="rounded border p-4"><h2 className="font-semibold">建議話術</h2>{manual ? <><p>請先選擇實際事件</p><select value={event} onChange={(e) => setEvent(e.target.value as typeof event)}><option value="">請選擇</option><option value="earthquake">地震</option><option value="typhoon">颱風</option><option value="flood">淹水</option><option value="other">其他</option></select><button type="button" disabled={!event} onClick={() => event && onLoad?.({ ...trigger, manualEventType: event })}>查看建議</button></> : <button type="button" onClick={() => onLoad?.(trigger)}>載入建議</button>}</div>;
}
export default RecommendationDialog;
