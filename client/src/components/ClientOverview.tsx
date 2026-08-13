import type { ReactNode } from "react";
import React from "react";

export type ClientOverviewProfile = {
  client?: {
    name?: string | null;
    occupationName?: string | null;
    occupationGrade?: string | null;
  };
  addresses?: Array<{
    isPrimary?: boolean;
    addressLine?: string | null;
  }>;
};

type ClientOverviewProps = {
  profile?: ClientOverviewProfile;
  children: ReactNode;
};

/** Basic identity/address/occupation context around the overview summary. */
export function ClientOverview({ profile, children }: ClientOverviewProps) {
  const client = profile?.client ?? {};
  const primaryAddress =
    profile?.addresses?.find(address => address.isPrimary) ??
    profile?.addresses?.[0];
  return (
    <section data-client360-section="overview" className="space-y-3">
      <div className="grid gap-3 rounded-xl border bg-muted/20 p-4 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">基本資料</p>
          <p className="font-medium">{client.name || "尚未填寫"}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">職業／職級</p>
          <p className="font-medium">
            {client.occupationName || "尚未填寫"}
            {client.occupationGrade ? `／${client.occupationGrade}` : ""}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">主要地址</p>
          <p className="truncate font-medium">
            {primaryAddress?.addressLine || "受保護或尚未填寫"}
          </p>
        </div>
      </div>
      {children}
    </section>
  );
}
