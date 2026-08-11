import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRocDate } from "./client360Date";

type Client360SummaryProps = { profile: any; onEdit: () => void };
const money = (value: unknown) => typeof value === "number" ? new Intl.NumberFormat("zh-TW", { style: "currency", currency: "TWD", maximumFractionDigits: 0 }).format(value) : "尚未填寫";
const text = (value: unknown) => value === null || value === undefined || value === "" ? "尚未填寫" : String(value);
const protectedIdentity = (value: unknown) => value ? "已保護／需授權檢視" : null;

export default function Client360Summary({ profile, onEdit }: Client360SummaryProps) {
  const client = profile.client;
  const financial = profile.financialProfile ?? {};
  const primaryAddress = profile.addresses?.find((address: any) => address.isPrimary) ?? profile.addresses?.[0];
  return (
    <div className="space-y-6">
      <div className="flex justify-end"><button type="button" onClick={onEdit} className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90">編輯客戶 360</button></div>
      <section className="grid gap-4 md:grid-cols-4">
        {[["個人總資產", financial.personalTotalAssets], ["金融資產", financial.financialAssetsTotal], ["不動產", financial.realEstateTotal], ["家庭年收入", financial.householdAnnualIncome]].map(([label, value]) => <Card key={String(label)} className="border-primary/10 bg-gradient-to-br from-card to-primary/[0.04]"><CardHeader className="pb-2"><CardDescription>{label}</CardDescription><CardTitle className="text-xl">{money(value)}</CardTitle></CardHeader></Card>)}
      </section>
      <Card><CardHeader><CardTitle>基本資料</CardTitle><CardDescription>顧問首頁先呈現可立即使用的聯絡與背景資訊。</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-3">{[["姓名", client.name], ["性別", client.gender], ["身分證字號", protectedIdentity(client.idNumber)], ["生日（民國）", formatRocDate(client.birthDate)], ["手機", client.phone], ["住家電話", client.homePhone], ["公司電話", client.companyPhone], ["信箱", client.email], ["住家地址", primaryAddress?.addressLine], ["職業類別／職級", client.occupation ? `${client.occupation}${client.occupationGrade ? `（職級 ${client.occupationGrade}）` : ""}` : null], ["服務單位", client.company], ["職稱", client.jobTitle], ["學歷", client.education], ["婚姻", client.maritalStatus]].map(([label, value]) => <div key={String(label)}><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 font-medium">{text(value)}</p></div>)}</CardContent></Card>
      <Card><CardHeader><CardTitle>財務狀況</CardTitle><CardDescription>金額以新台幣顯示；敏感銀行資訊只顯示保護狀態。</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-3">{[["工作年收入", financial.annualWorkIncome], ["其他年收入", financial.annualOtherIncome], ["股票", financial.stockValue], ["定存", financial.timeDepositValue], ["家庭總資產", financial.householdTotalAssets], ["主要貸款", financial.mortgageAmount], ["風險屬性", financial.riskProfile], ["往來銀行", financial.bankingSummaryProtected ? "已加密／需授權解密" : "尚未填寫"]].map(([label, value]) => <div key={String(label)}><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 font-medium">{typeof value === "number" ? money(value) : text(value)}</p></div>)}</CardContent></Card>
      <Card><CardHeader><CardTitle>資產明細</CardTitle><CardDescription>地址、貸款機構與備註在正式資料庫中以加密欄位保存。</CardDescription></CardHeader><CardContent>{profile.assets?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="pb-3">資產</th><th className="pb-3">類型</th><th className="pb-3 text-right">估值</th><th className="pb-3 text-right">貸款</th><th className="pb-3">狀態</th></tr></thead><tbody>{profile.assets.map((asset: any) => <tr key={asset.id} className="border-b last:border-0"><td className="py-3 font-medium">{text(asset.assetName)}</td><td className="py-3">{asset.assetKind === "real_estate" ? "不動產" : "金融資產"}／{asset.assetType}</td><td className="py-3 text-right">{money(asset.estimatedValue)}</td><td className="py-3 text-right">{money(asset.loanAmount)}</td><td className="py-3 text-muted-foreground">{asset.protectedFieldsPresent ? "敏感欄位已保護" : "合成資料"}</td></tr>)}</tbody></table></div> : <p className="text-sm text-muted-foreground">尚未建立資產明細。</p>}</CardContent></Card>
    </div>
  );
}
