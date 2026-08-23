import { GitBranch, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { HouseholdTreeDto } from "@shared/crm";
import {
  toHouseholdTreeView,
  type HouseholdTreeView,
} from "./householdTreeViewModel";

type HouseholdTreeProps = {
  tree: HouseholdTreeDto;
};

const MemberCard = ({ member }: { member: HouseholdTreeView["center"] }) => (
  <div className="min-w-32 rounded-lg border bg-background px-3 py-2 text-center shadow-sm">
    <p className="font-medium text-foreground">{member.name}</p>
    <p className="mt-0.5 text-xs text-muted-foreground">
      {member.relationshipLabel}
      {member.statusLabel ? ` · ${member.statusLabel}` : ""}
    </p>
  </div>
);

const Generation = ({
  label,
  members,
  emptyLabel,
  groups,
}: {
  label: string;
  members: HouseholdTreeView["above"];
  emptyLabel: string;
  groups?: Array<{ label: string; members: HouseholdTreeView["above"] }>;
}) => (
  <section aria-label={label} className="space-y-3">
    <div className="flex items-center gap-3">
      <span className="text-sm font-semibold text-muted-foreground">
        {label}
      </span>
      <div className="h-px flex-1 bg-border" />
    </div>
    {members.length ? (
      <div className="space-y-4">
        {groups?.length ? (
          groups.map(group => (
            <div key={group.label} className="space-y-2">
              <p className="text-center text-xs font-medium text-muted-foreground">
                {group.label}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {group.members.map(member => (
                  <MemberCard key={member.clientId} member={member} />
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="flex flex-wrap justify-center gap-3">
            {members.map(member => (
              <MemberCard key={member.clientId} member={member} />
            ))}
          </div>
        )}
      </div>
    ) : (
      <p className="text-center text-sm text-muted-foreground">{emptyLabel}</p>
    )}
  </section>
);

export function HouseholdTree({ tree }: HouseholdTreeProps) {
  const view = toHouseholdTreeView(tree);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b bg-muted/30 pb-4">
        <CardTitle className="flex items-center gap-2 text-lg">
          <GitBranch className="h-5 w-5 text-accent" />
          {view.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6 py-6">
        <Generation
          label="上一代"
          members={view.above}
          emptyLabel="尚未記錄上一代關係"
          groups={view.aboveGroups}
        />

        <div className="mx-auto h-5 w-px bg-border" aria-hidden="true" />
        <section aria-label="核心家戶" className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-foreground">
              核心家戶
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>
          <div className="flex flex-col items-center gap-3 md:flex-row md:justify-center">
            <MemberCard member={view.center} />
            <div
              className="hidden h-px w-8 bg-border md:block"
              aria-hidden="true"
            />
            <div className="w-full max-w-lg rounded-lg border border-dashed bg-muted/20 p-3">
              <p className="mb-2 text-center text-xs font-medium text-muted-foreground">
                配偶／手足
              </p>
              {view.same.length ? (
                <div className="flex flex-wrap justify-center gap-3">
                  {view.same.map(member => (
                    <MemberCard key={member.clientId} member={member} />
                  ))}
                </div>
              ) : (
                <p className="text-center text-sm text-muted-foreground">
                  尚未記錄同輩關係
                </p>
              )}
            </div>
          </div>
        </section>
        <div className="mx-auto h-5 w-px bg-border" aria-hidden="true" />

        <Generation
          label="下一代"
          members={view.below}
          emptyLabel="尚未記錄下一代關係"
          groups={view.belowGroups}
        />
        {view.other.length ? (
          <Generation label="其他關係" members={view.other} emptyLabel="" />
        ) : null}
      </CardContent>
    </Card>
  );
}

export function HouseholdTreeEmptyState() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
        <Users className="h-8 w-8 text-muted-foreground" />
        <div>
          <p className="font-medium">目前沒有可顯示的家戶</p>
          <p className="mt-1 text-sm text-muted-foreground">
            家戶關係完成安全寫入後，會在此呈現家族樹。
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
