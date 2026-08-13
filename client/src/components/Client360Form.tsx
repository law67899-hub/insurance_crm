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
import { Check, ChevronsUpDown, Plus, Trash2 } from "lucide-react";
import {
  OCCUPATION_CLASSIFICATIONS,
  type OccupationClassification,
} from "@/data/occupationClassifications";
import { formatRocDate, parseBirthDate } from "./client360Date";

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

const emptyAsset = () => ({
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

const emptyAddress = () => ({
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
    occupation: initialClient.occupation ?? initialClient.occupationName ?? "",
    occupationGrade: initialClient.occupationGrade ?? "",
    company: initialClient.company ?? initialClient.employerName ?? "",
    maritalStatus: initialClient.maritalStatus ?? "",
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
    bankingSummary: "",
  });
  const [addresses, setAddresses] = useState<any[]>(
    (initialData?.addresses?.length
      ? initialData.addresses
      : [emptyAddress()]
    ).map((address: any) => ({
      id: address.id,
      addressType: address.addressType ?? address.type ?? "residential",
      postalCode: address.postalCode ?? "",
      city: address.city ?? "",
      district: address.district ?? "",
      addressLine: address.addressLine ?? "",
      isPrimary: Boolean(address.isPrimary),
    }))
  );
  const [assets, setAssets] = useState<any[]>(
    (initialData?.assets ?? []).map((asset: any) => ({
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
    }))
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

  const selectedOccupation = OCCUPATION_CLASSIFICATIONS.find(
    item =>
      item.name === client.occupation && item.grade === client.occupationGrade
  );
  const occupationTriggerLabel = selectedOccupation
    ? `${selectedOccupation.majorCategory}／${selectedOccupation.name}（職級 ${selectedOccupation.grade}）`
    : client.occupation
      ? `${client.occupation}${client.occupationGrade ? `（職級 ${client.occupationGrade}）` : ""}`
      : "選擇職業類別／職級";
  const selectOccupation = (option: OccupationClassification) => {
    setClient(current => ({
      ...current,
      occupation: option.name,
      occupationGrade: option.grade,
    }));
    setOccupationOpen(false);
  };

  const updateClient = (key: string, value: string) =>
    setClient(current => ({ ...current, [key]: value }));
  const updateFinancial = (key: string, value: string) =>
    setFinancialProfile(current => ({ ...current, [key]: value }));
  const updateAddress = (index: number, key: string, value: string | boolean) =>
    setAddresses(current =>
      current.map((item, i) => (i === index ? { ...item, [key]: value } : item))
    );
  const updateAsset = (index: number, key: string, value: string) =>
    setAssets(current =>
      current.map((item, i) => (i === index ? { ...item, [key]: value } : item))
    );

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
      <section className="space-y-4 rounded-2xl border bg-card/60 p-5">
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

      <section className="space-y-4 rounded-2xl border bg-card/60 p-5">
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

      <section className="space-y-4 rounded-2xl border bg-card/60 p-5">
        <div>
          <h3 className="font-semibold">財務狀況</h3>
          <p className="text-sm text-muted-foreground">
            金額以新台幣記錄；總額由資產明細重新計算。
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {(
            [
              ["annualWorkIncome", "工作年收入"],
              ["annualOtherIncome", "其他年收入"],
              ["stockValue", "股票"],
              ["timeDepositValue", "定存"],
              ["householdAnnualIncome", "家庭年收入"],
              ["householdTotalAssets", "家庭總資產"],
              ["mortgageAmount", "主要貸款"],
            ] as const
          ).map(([key, label]) => (
            <div className="space-y-2" key={key}>
              <Label>{label}</Label>
              <Input
                type="number"
                min="0"
                value={financialProfile[key]}
                onChange={e => updateFinancial(key, e.target.value)}
              />
            </div>
          ))}
          <div className="space-y-2">
            <Label>婚姻</Label>
            <Select
              value={client.maritalStatus}
              onValueChange={value => updateClient("maritalStatus", value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="選擇婚姻狀態" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="married">已婚</SelectItem>
                <SelectItem value="single">未婚</SelectItem>
                <SelectItem value="divorced">離婚</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>居住狀態</Label>
            <Input
              value={financialProfile.housingStatus}
              onChange={e => updateFinancial("housingStatus", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>往來銀行（儲存時加密）</Label>
            <Input
              value={financialProfile.bankingSummary}
              onChange={e => updateFinancial("bankingSummary", e.target.value)}
              placeholder="可填多家銀行"
            />
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border bg-card/60 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">地址</h3>
            <p className="text-sm text-muted-foreground">
              可分開記錄住家、公司、帳單與其他地址。
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setAddresses(current => [...current, emptyAddress()])
            }
          >
            <Plus className="mr-1 h-4 w-4" />
            新增地址
          </Button>
        </div>
        <div className="space-y-4">
          {addresses.map((address, index) => (
            <div
              key={address.id ?? index}
              className="grid gap-3 rounded-xl border p-4 md:grid-cols-6"
            >
              <div className="space-y-2">
                <Label>類型</Label>
                <Select
                  value={address.addressType}
                  onValueChange={value =>
                    updateAddress(index, "addressType", value)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="residential">住家</SelectItem>
                    <SelectItem value="company">公司</SelectItem>
                    <SelectItem value="billing">帳單</SelectItem>
                    <SelectItem value="other">其他</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>郵遞區號</Label>
                <Input
                  value={address.postalCode}
                  onChange={e =>
                    updateAddress(index, "postalCode", e.target.value)
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>縣市</Label>
                <Input
                  value={address.city}
                  onChange={e => updateAddress(index, "city", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>區／鄉鎮</Label>
                <Input
                  value={address.district}
                  onChange={e =>
                    updateAddress(index, "district", e.target.value)
                  }
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>地址</Label>
                <Input
                  value={address.addressLine}
                  onChange={e =>
                    updateAddress(index, "addressLine", e.target.value)
                  }
                />
              </div>
              <div className="flex justify-end md:col-span-6">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setAddresses(current =>
                      current.length > 1
                        ? current.filter((_, i) => i !== index)
                        : current
                    )
                  }
                >
                  <Trash2 className="mr-1 h-4 w-4" />
                  移除
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border bg-card/60 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">金融資產／房屋土地</h3>
            <p className="text-sm text-muted-foreground">
              資產地址、貸款金額、銀行、利率與期數均可逐筆記錄。
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAssets(current => [...current, emptyAsset()])}
          >
            <Plus className="mr-1 h-4 w-4" />
            新增資產
          </Button>
        </div>
        {assets.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            尚未建立資產明細，請按「新增資產」。
          </div>
        ) : (
          <div className="space-y-4">
            {assets.map((asset, index) => (
              <div
                key={asset.id ?? index}
                className="space-y-4 rounded-xl border p-4"
              >
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="space-y-2">
                    <Label>資產類別</Label>
                    <Select
                      value={asset.assetKind}
                      onValueChange={value =>
                        updateAsset(index, "assetKind", value)
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="financial">金融資產</SelectItem>
                        <SelectItem value="real_estate">不動產</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>資產類型</Label>
                    <Select
                      value={asset.assetType}
                      onValueChange={value =>
                        updateAsset(index, "assetType", value)
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(asset.assetKind === "real_estate"
                          ? [
                              ["house", "房屋"],
                              ["land", "土地"],
                              ["parking", "車位"],
                              ["other", "其他"],
                            ]
                          : [
                              ["stock", "股票"],
                              ["time_deposit", "定存"],
                              ["fund", "基金"],
                              ["bond", "債券"],
                              ["cash", "現金"],
                              ["other", "其他"],
                            ]
                        ).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>資產名稱</Label>
                    <Input
                      value={asset.assetName}
                      onChange={e =>
                        updateAsset(index, "assetName", e.target.value)
                      }
                    />
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="space-y-2">
                    <Label>估值（元）</Label>
                    <Input
                      type="number"
                      min="0"
                      value={asset.estimatedValue}
                      onChange={e =>
                        updateAsset(index, "estimatedValue", e.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>持有比例（%）</Label>
                    <Input
                      type="number"
                      min="0.01"
                      max="100"
                      value={asset.ownershipShare}
                      onChange={e =>
                        updateAsset(index, "ownershipShare", e.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>
                      {asset.assetKind === "real_estate"
                        ? "地址（儲存時加密）"
                        : "金融機構（儲存時加密）"}
                    </Label>
                    <Input
                      value={
                        asset.assetKind === "real_estate"
                          ? asset.address
                          : asset.institutionName
                      }
                      onChange={e =>
                        updateAsset(
                          index,
                          asset.assetKind === "real_estate"
                            ? "address"
                            : "institutionName",
                          e.target.value
                        )
                      }
                    />
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="space-y-2">
                    <Label>貸款金額</Label>
                    <Input
                      type="number"
                      min="0"
                      value={asset.loanAmount}
                      onChange={e =>
                        updateAsset(index, "loanAmount", e.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>貸款機構</Label>
                    <Input
                      value={asset.loanInstitutionName}
                      onChange={e =>
                        updateAsset(
                          index,
                          "loanInstitutionName",
                          e.target.value
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>利率（%）</Label>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={asset.loanInterestRate}
                      onChange={e =>
                        updateAsset(index, "loanInterestRate", e.target.value)
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>貸款年期（月）</Label>
                    <Input
                      type="number"
                      min="1"
                      value={asset.loanTermMonths}
                      onChange={e =>
                        updateAsset(index, "loanTermMonths", e.target.value)
                      }
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setAssets(current =>
                        current.filter((_, i) => i !== index)
                      )
                    }
                  >
                    <Trash2 className="mr-1 h-4 w-4" />
                    移除資產
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-2xl border bg-card/60 p-5">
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
