import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatRocDate } from "./client360Date";

type Client360SummaryProps = { profile: any; onEdit?: () => void };

const text = (value: unknown) =>
  value === null || value === undefined || value === ""
    ? "尚未提供"
    : String(value);
const money = (value: unknown) => {
  if (value === null || value === undefined || value === "") return "尚未提供";
  const number = Number(value);
  return Number.isFinite(number)
    ? new Intl.NumberFormat("zh-TW", {
        style: "currency",
        currency: "TWD",
        maximumFractionDigits: 0,
      }).format(number)
    : "尚未提供";
};
const protectedValue = (value: unknown) => (value ? "已加密保護" : "尚未提供");

export default function Client360Summary({
  profile,
  onEdit,
}: Client360SummaryProps) {
  const client = profile.client ?? {};
  const financial = profile.financialProfile ?? {};
  const primaryAddress =
    profile.addresses?.find((address: any) => address.isPrimary) ??
    profile.addresses?.[0];
  const identity = client.identityNumber ?? client.idNumber;
  const mobile = client.mobilePhone ?? client.phone;
  const occupation = client.occupationName ?? client.occupation;
  const employer = client.employerName ?? client.company;
  const info = [
    ["姓名", client.name],
    ["身分證字號", protectedValue(identity)],
    ["生日（民國）", formatRocDate(client.birthDate)],
    ["手機", mobile],
    ["住家電話", client.homePhone],
    ["公司電話", client.companyPhone],
    ["信箱", client.email],
    ["住家地址", primaryAddress?.addressLine],
    [
      "職業／職級",
      occupation
        ? `${occupation}${client.occupationGrade ? `／職級 ${client.occupationGrade}` : ""}`
        : null,
    ],
    ["服務單位", employer],
    ["職稱", client.jobTitle],
    ["學歷", client.education],
    ["婚姻", client.maritalStatus],
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button
          type="button"
          onClick={onEdit}
          disabled={!onEdit}
          className={!onEdit ? "hidden" : undefined}
        >
          編輯客戶 360
        </Button>
      </div>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["個人總資產", financial.personalTotalAssets],
          ["金融資產", financial.financialAssetsTotal],
          ["不動產", financial.realEstateTotal],
          ["家庭年所得", financial.householdAnnualIncome],
        ].map(([label, value]) => (
          <Card
            key={String(label)}
            className="border-primary/10 bg-gradient-to-br from-card to-primary/[0.04]"
          >
            <CardHeader className="pb-2">
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-xl">{money(value)}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </section>
      <Card>
        <CardHeader>
          <CardTitle>基本資料</CardTitle>
          <CardDescription>
            僅顯示目前工作區可讀取的資料，敏感欄位維持遮罩。
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {info.map(([label, value]) => (
            <div key={String(label)}>
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                {label}
              </p>
              <p className="mt-1 font-medium">{text(value)}</p>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>財務狀況</CardTitle>
          <CardDescription>
            金額以新臺幣呈現，總資產由正式資料庫計算。
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["工作年收入", financial.annualWorkIncome],
            ["其他年收入", financial.annualOtherIncome],
            ["股票", financial.stockValue],
            ["定存", financial.timeDepositValue],
            ["家庭總資產", financial.householdTotalAssets],
            ["往來銀行", financial.bankingSummary],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                {label}
              </p>
              <p className="mt-1 font-medium">
                {label === "往來銀行" ? text(value) : money(value)}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>資產與貸款</CardTitle>
          <CardDescription>
            資產地址、金融機構與貸款欄位依權限顯示保護狀態。
          </CardDescription>
        </CardHeader>
        <CardContent>
          {profile.assets?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-3">資產</th>
                    <th className="pb-3">類型</th>
                    <th className="pb-3 text-right">估值</th>
                    <th className="pb-3 text-right">貸款</th>
                    <th className="pb-3">保護狀態</th>
                  </tr>
                </thead>
                <tbody>
                  {profile.assets.map((asset: any) => (
                    <tr key={asset.id} className="border-b last:border-0">
                      <td className="py-3 font-medium">
                        {text(asset.assetName)}
                      </td>
                      <td className="py-3">
                        {asset.assetKind === "real_estate"
                          ? "不動產"
                          : "金融資產"}
                        ／{asset.assetType}
                      </td>
                      <td className="py-3 text-right">
                        {money(asset.estimatedValue)}
                      </td>
                      <td className="py-3 text-right">
                        {money(asset.loanAmount)}
                      </td>
                      <td className="py-3 text-muted-foreground">
                        {asset.address || asset.institutionName
                          ? "敏感欄位已保護"
                          : "尚未提供"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">目前沒有資產資料。</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
