import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type AddressRow = {
  id?: string;
  addressType: string;
  postalCode: string;
  city: string;
  district: string;
  addressLine: string;
  isPrimary: boolean;
};

type ClientAddressEditorProps = {
  addresses: AddressRow[];
  onAdd: () => void;
  onUpdate: (
    index: number,
    key: keyof AddressRow,
    value: string | boolean
  ) => void;
  onRemove: (index: number) => void;
};

export function ClientAddressEditor({
  addresses,
  onAdd,
  onUpdate,
  onRemove,
}: ClientAddressEditorProps) {
  return (
    <section
      data-client360-section="addresses"
      className="space-y-4 rounded-2xl border bg-card/60 p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">地址</h3>
          <p className="text-sm text-muted-foreground">
            可分開記錄住家、公司、帳單與其他地址。
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onAdd}>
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
                onValueChange={value => onUpdate(index, "addressType", value)}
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
                onChange={event =>
                  onUpdate(index, "postalCode", event.target.value)
                }
              />
            </div>
            <div className="space-y-2">
              <Label>縣市</Label>
              <Input
                value={address.city}
                onChange={event => onUpdate(index, "city", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>區／鄉鎮</Label>
              <Input
                value={address.district}
                onChange={event =>
                  onUpdate(index, "district", event.target.value)
                }
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label>地址</Label>
              <Input
                value={address.addressLine}
                onChange={event =>
                  onUpdate(index, "addressLine", event.target.value)
                }
              />
            </div>
            <div className="flex justify-end md:col-span-6">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={addresses.length === 1}
                onClick={() => onRemove(index)}
              >
                <Trash2 className="mr-1 h-4 w-4" />
                移除
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
