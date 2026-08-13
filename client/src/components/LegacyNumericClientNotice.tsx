import { hasFormalClientIds } from "@/features/clients/legacyNumericClients";

export function LegacyNumericClientNotice({
  clients,
}: {
  clients: Array<{ id: string | number }>;
}) {
  if (!hasFormalClientIds(clients)) return null;
  return (
    <p
      role="status"
      className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
    >
      此頁仍使用舊版數字客戶編號；正式 UUID 保戶請回到 Client 360
      操作，避免誤建立不完整資料。
    </p>
  );
}
