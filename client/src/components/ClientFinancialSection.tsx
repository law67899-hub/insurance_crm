import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type FinancialFieldState = {
  annualWorkIncome: string;
  annualOtherIncome: string;
  householdAnnualIncome: string;
  householdTotalAssets: string;
  bankingSummary: string;
};

export type FinancialDerivedTotals = {
  financialAssetsTotal: string;
  realEstateTotal: string;
  personalTotalAssets: string;
  stockValue: string;
  timeDepositValue: string;
  mortgageAmount: string;
};

type ClientFinancialSectionProps = {
  financialProfile: FinancialFieldState;
  derivedTotals: FinancialDerivedTotals;
  maritalStatus: string;
  onFinancialChange: (key: keyof FinancialFieldState, value: string) => void;
  onMaritalChange: (value: string) => void;
};

const editableFields: Array<[keyof FinancialFieldState, string]> = [
  ["annualWorkIncome", "工作年收入"],
  ["annualOtherIncome", "其他年收入"],
  ["householdAnnualIncome", "家庭年所得"],
  ["householdTotalAssets", "家庭總資產"],
];

const derivedLabels: Array<[keyof FinancialDerivedTotals, string]> = [
  ["financialAssetsTotal", "金融資產合計"],
  ["realEstateTotal", "不動產合計"],
  ["personalTotalAssets", "個人總資產"],
  ["stockValue", "股票合計"],
  ["timeDepositValue", "定存合計"],
  ["mortgageAmount", "貸款合計"],
];

export function ClientFinancialSection({
  financialProfile,
  derivedTotals,
  maritalStatus,
  onFinancialChange,
  onMaritalChange,
}: ClientFinancialSectionProps) {
  return (
    <section
      data-client360-section="financial"
      className="space-y-4 rounded-2xl border bg-card/60 p-5"
    >
      <div>
        <h3 className="font-semibold">財務狀況</h3>
        <p className="text-sm text-muted-foreground">
          收入、家庭資產與往來銀行；資產衍生總額為唯讀。
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {derivedLabels.map(([key, label]) => (
          <div key={key} className="rounded-xl border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">{label}（計算）</p>
            <p className="mt-1 font-semibold tabular-nums">
              NT$ {derivedTotals[key]}
            </p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {editableFields.map(([key, label]) => (
          <div className="space-y-2" key={key}>
            <Label>{label}</Label>
            <Input
              type="number"
              min="0"
              value={financialProfile[key]}
              onChange={event => onFinancialChange(key, event.target.value)}
            />
          </div>
        ))}
        <div className="space-y-2">
          <Label>婚姻</Label>
          <Select value={maritalStatus} onValueChange={onMaritalChange}>
            <SelectTrigger>
              <SelectValue placeholder="請選擇婚姻狀態" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="married">已婚</SelectItem>
              <SelectItem value="unmarried">未婚</SelectItem>
              <SelectItem value="divorced">離婚</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>往來銀行（儲存時加密）</Label>
          <Input
            value={financialProfile.bankingSummary}
            onChange={event =>
              onFinancialChange("bankingSummary", event.target.value)
            }
          />
        </div>
      </div>
    </section>
  );
}
