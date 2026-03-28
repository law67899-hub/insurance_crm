import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ClientFormProps {
  initialData?: any;
  onSubmit: (data: any) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export default function ClientForm({
  initialData,
  onSubmit,
  onCancel,
  isLoading = false,
}: ClientFormProps) {
  const [formData, setFormData] = useState({
    name: initialData?.name || "",
    phone: initialData?.phone || "",
    email: initialData?.email || "",
    address: initialData?.address || "",
    birthDate: initialData?.birthDate
      ? new Date(initialData.birthDate).toISOString().split("T")[0]
      : "",
    idNumber: initialData?.idNumber || "",
    occupation: initialData?.occupation || "",
    company: initialData?.company || "",
    annualIncome: initialData?.annualIncome || "",
    interests: initialData?.interests || "",
    healthStatus: initialData?.healthStatus || "",
    existingDiseases: initialData?.existingDiseases || "",
    allergies: initialData?.allergies || "",
    notes: initialData?.notes || "",
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 基本資訊 */}
        <div>
          <Label htmlFor="name">姓名 *</Label>
          <Input
            id="name"
            name="name"
            value={formData.name}
            onChange={handleChange}
            required
            placeholder="請輸入客戶姓名"
          />
        </div>

        <div>
          <Label htmlFor="phone">電話</Label>
          <Input
            id="phone"
            name="phone"
            value={formData.phone}
            onChange={handleChange}
            placeholder="請輸入電話號碼"
          />
        </div>

        <div>
          <Label htmlFor="email">信箱</Label>
          <Input
            id="email"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleChange}
            placeholder="請輸入電子郵件"
          />
        </div>

        <div>
          <Label htmlFor="birthDate">出生日期</Label>
          <Input
            id="birthDate"
            name="birthDate"
            type="date"
            value={formData.birthDate}
            onChange={handleChange}
          />
        </div>

        <div>
          <Label htmlFor="idNumber">身分證字號</Label>
          <Input
            id="idNumber"
            name="idNumber"
            value={formData.idNumber}
            onChange={handleChange}
            placeholder="請輸入身分證字號"
          />
        </div>

        <div>
          <Label htmlFor="address">地址</Label>
          <Input
            id="address"
            name="address"
            value={formData.address}
            onChange={handleChange}
            placeholder="請輸入地址"
          />
        </div>

        {/* 職業與財務 */}
        <div>
          <Label htmlFor="occupation">職業</Label>
          <Input
            id="occupation"
            name="occupation"
            value={formData.occupation}
            onChange={handleChange}
            placeholder="請輸入職業"
          />
        </div>

        <div>
          <Label htmlFor="company">公司</Label>
          <Input
            id="company"
            name="company"
            value={formData.company}
            onChange={handleChange}
            placeholder="請輸入公司名稱"
          />
        </div>

        <div>
          <Label htmlFor="annualIncome">年收入</Label>
          <Input
            id="annualIncome"
            name="annualIncome"
            type="number"
            value={formData.annualIncome}
            onChange={handleChange}
            placeholder="請輸入年收入"
          />
        </div>

        {/* 健康資訊 */}
        <div>
          <Label htmlFor="interests">興趣愛好</Label>
          <Input
            id="interests"
            name="interests"
            value={formData.interests}
            onChange={handleChange}
            placeholder="請輸入興趣愛好"
          />
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <Label htmlFor="healthStatus">身體狀況</Label>
          <Textarea
            id="healthStatus"
            name="healthStatus"
            value={formData.healthStatus}
            onChange={handleChange}
            placeholder="請輸入身體狀況"
            rows={3}
          />
        </div>

        <div>
          <Label htmlFor="existingDiseases">既有疾病</Label>
          <Textarea
            id="existingDiseases"
            name="existingDiseases"
            value={formData.existingDiseases}
            onChange={handleChange}
            placeholder="請輸入既有疾病"
            rows={3}
          />
        </div>

        <div>
          <Label htmlFor="allergies">過敏史</Label>
          <Textarea
            id="allergies"
            name="allergies"
            value={formData.allergies}
            onChange={handleChange}
            placeholder="請輸入過敏史"
            rows={3}
          />
        </div>

        <div>
          <Label htmlFor="notes">備註</Label>
          <Textarea
            id="notes"
            name="notes"
            value={formData.notes}
            onChange={handleChange}
            placeholder="請輸入其他備註"
            rows={3}
          />
        </div>
      </div>

      <div className="flex gap-2 justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isLoading}
        >
          取消
        </Button>
        <Button type="submit" disabled={isLoading}>
          {isLoading ? "保存中..." : "保存"}
        </Button>
      </div>
    </form>
  );
}
