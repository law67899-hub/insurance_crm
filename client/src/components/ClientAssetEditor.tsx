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
import { Plus, Trash2 } from "lucide-react";

export type AssetRow = {
  id?: string;
  assetKind: "financial" | "real_estate";
  assetType: string;
  assetName: string;
  institutionName: string;
  address: string;
  estimatedValue: string;
  ownershipShare: string;
  loanAmount: string;
  loanInstitutionName: string;
  loanInterestRate: string;
  loanTermMonths: string;
  monthlyPayment: string;
  currency: string;
  valuationDate: string;
  notes: string;
};

type ClientAssetEditorProps = {
  assets: AssetRow[];
  onAdd: () => void;
  onUpdate: (index: number, key: keyof AssetRow, value: string) => void;
  onRemove: (index: number) => void;
};

export function ClientAssetEditor({
  assets,
  onAdd,
  onUpdate,
  onRemove,
}: ClientAssetEditorProps) {
  return (
    <section
      data-client360-section="assets"
      className="space-y-4 rounded-2xl border bg-card/60 p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">資產與貸款明細</h3>
          <p className="text-sm text-muted-foreground">
            房屋、土地、金融資產及貸款資料。
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onAdd}>
          <Plus className="mr-1 h-4 w-4" />
          新增資產
        </Button>
      </div>
      {assets.length === 0 ? (
        <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          尚未建立資產明細。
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
                  <Label>資產類型</Label>
                  <Select
                    value={asset.assetKind}
                    onValueChange={value => onUpdate(index, "assetKind", value)}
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
                  <Label>資產子類</Label>
                  <Select
                    value={asset.assetType}
                    onValueChange={value => onUpdate(index, "assetType", value)}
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
                    onChange={event =>
                      onUpdate(index, "assetName", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>估計價值</Label>
                  <Input
                    type="number"
                    min="0"
                    value={asset.estimatedValue}
                    onChange={event =>
                      onUpdate(index, "estimatedValue", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>持有比例</Label>
                  <Input
                    type="number"
                    min="0.01"
                    max="100"
                    value={asset.ownershipShare}
                    onChange={event =>
                      onUpdate(index, "ownershipShare", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>
                    {asset.assetKind === "real_estate"
                      ? "資產地址"
                      : "往來機構"}
                  </Label>
                  <Input
                    value={
                      asset.assetKind === "real_estate"
                        ? asset.address
                        : asset.institutionName
                    }
                    onChange={event =>
                      onUpdate(
                        index,
                        asset.assetKind === "real_estate"
                          ? "address"
                          : "institutionName",
                        event.target.value
                      )
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>貸款金額</Label>
                  <Input
                    type="number"
                    min="0"
                    value={asset.loanAmount}
                    onChange={event =>
                      onUpdate(index, "loanAmount", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>貸款銀行</Label>
                  <Input
                    value={asset.loanInstitutionName}
                    onChange={event =>
                      onUpdate(index, "loanInstitutionName", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>利率％</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={asset.loanInterestRate}
                    onChange={event =>
                      onUpdate(index, "loanInterestRate", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>貸款期數（月）</Label>
                  <Input
                    type="number"
                    min="1"
                    value={asset.loanTermMonths}
                    onChange={event =>
                      onUpdate(index, "loanTermMonths", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>每月還款</Label>
                  <Input
                    type="number"
                    min="0"
                    value={asset.monthlyPayment}
                    onChange={event =>
                      onUpdate(index, "monthlyPayment", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>估值日期</Label>
                  <Input
                    type="date"
                    value={asset.valuationDate}
                    onChange={event =>
                      onUpdate(index, "valuationDate", event.target.value)
                    }
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>資產備註</Label>
                  <Textarea
                    value={asset.notes}
                    onChange={event =>
                      onUpdate(index, "notes", event.target.value)
                    }
                    rows={2}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(index)}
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
  );
}
