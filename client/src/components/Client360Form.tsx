import { useMemo, useState } from "react";
import React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  OCCUPATION_CLASSIFICATIONS,
  type OccupationClassification,
} from "@/data/occupationClassifications";
import { formatRocDate, parseBirthDate } from "./client360Date";
import { ClientAddressEditor, type AddressRow } from "./ClientAddressEditor";
import { ClientAssetEditor, type AssetRow } from "./ClientAssetEditor";
import {
  ClientFinancialSection,
  type FinancialDerivedTotals,
  type FinancialFieldState,
} from "./ClientFinancialSection";

type Client360FormProps = {
  initialData: any;
  onSubmit: (data: any) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
};

const asDate = (value: unknown) =>
  value ? new Date(String(value)).toISOString().slice(0, 10) : "";
const asNumber = (value: unknown) =>
  value === null || value === undefined || value === "" ? "" : String(value);

const emptyAsset = (): AssetRow => ({
  assetKind: "financial",
  assetType: "stock",
  assetName: "",
  institutionName: "",
  address: "",
  estimatedValue: "",
  ownershipShare: "100",
  loanAmount: "",
  loanInstitutionName: "",
  loanInterestRate: "",
  loanTermMonths: "",
  monthlyPayment: "",
  currency: "TWD",
  valuationDate: "",
  notes: "",
});

const emptyAddress = (): AddressRow => ({
  addressType: "residential",
  postalCode: "",
  city: "",
  district: "",
  addressLine: "",
  isPrimary: false,
});

export default function Client360Form({
  initialData,
  onSubmit,
  onCancel,
  isLoading = false,
}: Client360FormProps) {
  const initialClient = initialData?.client ?? initialData ?? {};
  const initialFinancial = initialData?.financialProfile ?? {};
  const initialBirthDate = parseBirthDate(initialClient.birthDate);
  const [client, setClient] = useState({
    name: initialClient.name ?? "",
    gender: initialClient.gender ?? "",
    birthDate: initialBirthDate ?? "",
    idNumber: initialClient.idNumber ?? initialClient.identityNumber ?? "",
    phone: initialClient.phone ?? initialClient.mobilePhone ?? "",
    homePhone: initialClient.homePhone ?? "",
    companyPhone: initialClient.companyPhone ?? "",
    companyExtension: initialClient.companyExtension ?? "",
    fax: initialClient.fax ?? "",
    email: initialClient.email ?? "",
    education: initialClient.education ?? "",
    occupationCode: initialClient.occupationCode ?? "",
    occupation: initialClient.occupation ?? initialClient.occupationName ?? "",
    occupationGrade: initialClient.occupationGrade ?? "",
    company: initialClient.company ?? initialClient.employerName ?? "",
    maritalStatus:
      initialClient.maritalStatus === "single"
        ? "unmarried"
        : (initialClient.maritalStatus ?? ""),
    jobTitle: initialClient.jobTitle ?? "",
    jobContent: initialClient.jobContent ?? "",
    militaryStatus: initialClient.militaryStatus ?? "",
    notes: initialClient.notes ?? "",
  });
  const [birthDateInput, setBirthDateInput] = useState(() =>
    formatRocDate(initialBirthDate)
  );
  const [financialProfile, setFinancialProfile] = useState({
    annualWorkIncome: asNumber(initialFinancial.annualWorkIncome),
    annualOtherIncome: asNumber(initialFinancial.annualOtherIncome),
    stockValue: asNumber(initialFinancial.stockValue),
    timeDepositValue: asNumber(initialFinancial.timeDepositValue),
    householdAnnualIncome: asNumber(initialFinancial.householdAnnualIncome),
    householdTotalAssets: asNumber(initialFinancial.householdTotalAssets),
    mortgageAmount: asNumber(initialFinancial.mortgageAmount),
    householdIncomeBand: initialFinancial.householdIncomeBand ?? "",
    personalIncomeBand: initialFinancial.personalIncomeBand ?? "",
    housingStatus: initialFinancial.housingStatus ?? "",
    monthlyInvestmentBand: initialFinancial.monthlyInvestmentBand ?? "",
    riskProfile: initialFinancial.riskProfile ?? "",
    riskProfileExpiresOn: asDate(initialFinancial.riskProfileExpiresOn),
    vipTier: initialFinancial.vipTier ?? "",
    relationshipLevel: initialFinancial.relationshipLevel ?? "",
    economicRating: asNumber(initialFinancial.economicRating),
    bankingSummary: initialFinancial.bankingSummary ?? "",
  });
  const [addresses, setAddresses] = useState<AddressRow[]>(
    (initialData?.addresses?.length
      ? initialData.addresses
      : [emptyAddress()]
    ).map(
      (address: any): AddressRow => ({
        id: address.id,
        addressType: address.addressType ?? address.type ?? "residential",
        postalCode: address.postalCode ?? "",
        city: address.city ?? "",
        district: address.district ?? "",
        addressLine: address.addressLine ?? "",
        isPrimary: Boolean(address.isPrimary),
      })
    )
  );
  const [assets, setAssets] = useState<AssetRow[]>(
    (initialData?.assets ?? []).map(
      (asset: any): AssetRow => ({
        ...emptyAsset(),
        id: asset.id,
        assetKind: asset.assetKind ?? "financial",
        assetType: asset.assetType ?? "other",
        assetName: asset.assetName ?? "",
        institutionName: asset.institutionName ?? "",
        address: asset.address ?? "",
        estimatedValue: asNumber(asset.estimatedValue),
        ownershipShare: asNumber(asset.ownershipShare || 100),
        loanAmount: asNumber(asset.loanAmount),
        loanInstitutionName:
          asset.loanInstitutionName ?? asset.loanInstitution ?? "",
        loanInterestRate: asNumber(asset.loanInterestRate),
        loanTermMonths: asNumber(asset.loanTermMonths),
        monthlyPayment: asNumber(asset.monthlyPayment),
        currency: asset.currency ?? "TWD",
        valuationDate: asDate(asset.valuationDate),
        notes: asset.notes ?? "",
      })
    )
  );

  const normalizedBirthDate = parseBirthDate(birthDateInput);
  const [occupationOpen, setOccupationOpen] = useState(false);
  const age = useMemo(() => {
    if (!normalizedBirthDate) return null;
    const birth = new Date(`${normalizedBirthDate}T00:00:00`);
    const today = new Date();
    let value = today.getFullYear() - birth.getFullYear();
    if (
      today < new Date(today.getFullYear(), birth.getMonth(), birth.getDate())
    )
      value -= 1;
    return value >= 0 ? value : null;
  }, [normalizedBirthDate]);

  const selectedOccupation = OCCUPATION_CLASSIFICATIONS.find(item =>
    client.occupationCode
      ? item.code === client.occupationCode
      : item.name === client.occupation && item.grade === client.occupationGrade
  );
  const occupationTriggerLabel = selectedOccupation
    ? `${selectedOccupation.majorCategory}／${selectedOccupation.name}（職級 ${selectedOccupation.grade}）`
    : client.occupation
      ? `${client.occupation}${client.occupationGrade ? `（職級 ${client.occupationGrade}）` : ""}`
      : "選擇職業類別／職級";
  const selectOccupation = (option: OccupationClassification) => {
    setClient(current => ({
      ...current,
      occupationCode: option.code,
      occupation: option.name,
      occupationGrade: option.grade,
    }));
    setOccupationOpen(false);
  };

  const updateClient = (key: string, value: string) =>
    setClient(current => ({ ...current, [key]: value }));
  const updateFinancial = (key: keyof FinancialFieldState, value: string) =>
    setFinancialProfile(current => ({ ...current, [key]: value }));
  const updateAddress = (
    index: number,
    key: keyof AddressRow,
    value: string | boolean
  ) =>
    setAddresses(current =>
      current.map((item, i) => (i === index ? { ...item, [key]: value } : item))
    );
  const updateAsset = (index: number, key: keyof AssetRow, value: string) =>
    setAssets(current =>
      current.map((item, i) => (i === index ? { ...item, [key]: value } : item))
    );

  const derivedTotals = useMemo<FinancialDerivedTotals>(() => {
    const valueOf = (asset: AssetRow) => {
      const estimated = Number(asset.estimatedValue || 0);
      const share = Number(asset.ownershipShare || 100);
      return Number.isFinite(estimated) && Number.isFinite(share)
        ? (estimated * share) / 100
        : 0;
    };
    const sum = (values: number[]) =>
      values.reduce((total, value) => total + value, 0);
    const financialAssetsTotal = sum(
      assets.filter(asset => asset.assetKind === "financial").map(valueOf)
    );
    const realEstateTotal = sum(
      assets.filter(asset => asset.assetKind === "real_estate").map(valueOf)
    );
    const stockValue = sum(
      assets.filter(asset => asset.assetType === "stock").map(valueOf)
    );
    const timeDepositValue = sum(
      assets.filter(asset => asset.assetType === "time_deposit").map(valueOf)
    );
    const mortgageAmount = sum(
      assets.map(asset => Number(asset.loanAmount || 0)).filter(Number.isFinite)
    );
    const money = (value: number) => value.toFixed(2);

    return {
      financialAssetsTotal: money(financialAssetsTotal),
      realEstateTotal: money(realEstateTotal),
      personalTotalAssets: money(financialAssetsTotal + realEstateTotal),
      stockValue: money(stockValue),
      timeDepositValue: money(timeDepositValue),
      mortgageAmount: money(mortgageAmount),
    };
  }, [assets]);

  const numeric = (value: string) => (value === "" ? null : Number(value));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await onSubmit({
      client: {
        ...client,
        idNumber: client.idNumber || null,
        birthDate: normalizedBirthDate,
      },
      financialProfile: {
        ...financialProfile,
        annualWorkIncome: numeric(financialProfile.annualWorkIncome),
        annualOtherIncome: numeric(financialProfile.annualOtherIncome),
        stockValue: numeric(financialProfile.stockValue),
        timeDepositValue: numeric(financialProfile.timeDepositValue),
        householdAnnualIncome: numeric(financialProfile.householdAnnualIncome),
        householdTotalAssets: numeric(financialProfile.householdTotalAssets),
        mortgageAmount: numeric(financialProfile.mortgageAmount),
        economicRating: numeric(financialProfile.economicRating),
        riskProfileExpiresOn: financialProfile.riskProfileExpiresOn || null,
      },
      addresses: addresses.map((address, index) => ({
        ...address,
        isPrimary: index === 0 ? true : address.isPrimary,
      })),
      assets: assets.map(asset => ({
        ...asset,
        estimatedValue: numeric(asset.estimatedValue) ?? 0,
        ownershipShare: numeric(asset.ownershipShare) ?? 100,
        loanAmount: numeric(asset.loanAmount),
        loanInterestRate: numeric(asset.loanInterestRate),
        loanTermMonths: numeric(asset.loanTermMonths),
        monthlyPayment: numeric(asset.monthlyPayment),
        valuationDate: asset.valuationDate || null,
      })),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <section
        data-client360-section="basic"
        className="space-y-4 rounded-2xl border bg-card/60 p-5"
      >
        <div>
          <h3 className="font-semibold">基本資料</h3>
          <p className="text-sm text-muted-foreground">
            聯絡與識別資料會依權限遮罩。
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2 md:col-span-2">
            <Label>姓名 *</Label>
            <Input
              value={client.name}
              onChange={e => updateClient("name", e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>性別</Label>
            <Select
              value={client.gender}
              onValueChange={value => updateClient("gender", value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="選擇性別" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="male">男性</SelectItem>
                <SelectItem value="female">女性</SelectItem>
                <SelectItem value="other">其他</SelectItem>
                <SelectItem value="unknown">未提供</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>身分證字號</Label>
            <Input
              value={client.idNumber}
              onChange={e => updateClient("idNumber", e.target.value)}
              placeholder="儲存時加密"
            />
          </div>
          <div className="space-y-2">
            <Label>生日（民國）</Label>
            <Input
              type="text"
              inputMode="numeric"
              value={birthDateInput}
              onChange={e => setBirthDateInput(e.target.value)}
              onBlur={() => {
                if (normalizedBirthDate)
                  setBirthDateInput(formatRocDate(normalizedBirthDate));
              }}
              placeholder="例如 民國77/04/15"
            />
          </div>
          <div className="space-y-2">
            <Label>年齡（自動計算）</Label>
            <Input
              value={age === null ? "" : `${age} 歲`}
              readOnly
              className="bg-muted/50"
            />
          </div>
          <div className="space-y-2">
            <Label>手機</Label>
            <Input
              value={client.phone}
              onChange={e => updateClient("phone", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>住家電話</Label>
            <Input
              value={client.homePhone}
              onChange={e => updateClient("homePhone", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>公司電話</Label>
            <Input
              value={client.companyPhone}
              onChange={e => updateClient("companyPhone", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>信箱</Label>
            <Input
              type="email"
              value={client.email}
              onChange={e => updateClient("email", e.target.value)}
            />
          </div>
        </div>
      </section>

      <ClientAddressEditor
        addresses={addresses}
        onAdd={() => setAddresses(current => [...current, emptyAddress()])}
        onUpdate={updateAddress}
        onRemove={index =>
          setAddresses(current =>
            current.length > 1
              ? current.filter((_, itemIndex) => itemIndex !== index)
              : current
          )
        }
      />

      <section
        data-client360-section="occupation"
        className="space-y-4 rounded-2xl border bg-card/60 p-5"
      >
        <div>
          <h3 className="font-semibold">經歷／學歷</h3>
          <p className="text-sm text-muted-foreground">
            職業類別與職級依附檔台灣職業分類表選取；其他背景資料可補充說明。
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label>職業類別／職級（台灣職業分類表）</Label>
            <Popover open={occupationOpen} onOpenChange={setOccupationOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-expanded={occupationOpen}
                  className="w-full justify-between text-left font-normal"
                >
                  <span className="truncate">{occupationTriggerLabel}</span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="w-[min(36rem,calc(100vw-2rem))] p-0"
                align="start"
              >
                <Command>
                  <CommandInput placeholder="搜尋職業、類別或代碼…" />
                  <CommandList className="max-h-80">
                    <CommandEmpty>找不到符合的職業</CommandEmpty>
                    <CommandGroup
                      heading={`台灣職業分類（${OCCUPATION_CLASSIFICATIONS.length} 筆）`}
                    >
                      {OCCUPATION_CLASSIFICATIONS.map(option => (
                        <CommandItem
                          key={option.code}
                          value={`${option.code} ${option.majorCategory} ${option.name} 職級${option.grade}`}
                          onSelect={() => selectOccupation(option)}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              selectedOccupation?.code === option.code
                                ? "opacity-100"
                                : "opacity-0"
                            )}
                          />
                          <div className="min-w-0">
                            <p className="truncate">{option.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {option.majorCategory} · 職級 {option.grade} ·{" "}
                              {option.code}
                            </p>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            <p className="text-xs text-muted-foreground">
              選定後會保存職業名稱與職級；代碼先供查找與核對。
            </p>
          </div>
          <div className="space-y-2">
            <Label>服務單位</Label>
            <Input
              value={client.company}
              onChange={e => updateClient("company", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>職稱</Label>
            <Input
              value={client.jobTitle}
              onChange={e => updateClient("jobTitle", e.target.value)}
            />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>工作內容</Label>
            <Textarea
              value={client.jobContent}
              onChange={e => updateClient("jobContent", e.target.value)}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label>學歷</Label>
            <Select
              value={client.education}
              onValueChange={value => updateClient("education", value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="選擇學歷" />
              </SelectTrigger>
              <SelectContent>
                {[
                  "國小",
                  "國中",
                  "高中職",
                  "專科大學",
                  "碩士",
                  "博士",
                  "其他",
                ].map(value => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>兵役</Label>
            <Select
              value={client.militaryStatus}
              onValueChange={value => updateClient("militaryStatus", value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="選擇兵役狀態" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="served">已服役</SelectItem>
                <SelectItem value="exempt">免役</SelectItem>
                <SelectItem value="deferred">延期</SelectItem>
                <SelectItem value="not_applicable">不適用</SelectItem>
                <SelectItem value="unknown">未提供</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      <ClientFinancialSection
        financialProfile={financialProfile}
        derivedTotals={derivedTotals}
        maritalStatus={client.maritalStatus}
        onFinancialChange={updateFinancial}
        onMaritalChange={value => updateClient("maritalStatus", value)}
      />

      <ClientAssetEditor
        assets={assets}
        onAdd={() => setAssets(current => [...current, emptyAsset()])}
        onUpdate={updateAsset}
        onRemove={index =>
          setAssets(current =>
            current.filter((_, itemIndex) => itemIndex !== index)
          )
        }
      />

      <section
        data-client360-section="notes"
        className="space-y-2 rounded-2xl border bg-card/60 p-5"
      >
        <Label>備註</Label>
        <Textarea
          value={client.notes}
          onChange={e => updateClient("notes", e.target.value)}
          rows={4}
          placeholder="記錄顧問需要知道的補充事項"
        />
      </section>
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isLoading}
        >
          取消
        </Button>
        <Button type="submit" disabled={isLoading}>
          {isLoading ? "儲存中…" : "儲存客戶 360"}
        </Button>
      </div>
    </form>
  );
}
