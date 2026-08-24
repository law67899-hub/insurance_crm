import { TRPCError } from "@trpc/server";

export function assertOwnerIdentity(
  user: { openId: string; role: string } | null,
  ownerOpenId: string,
) {
  if (!user || !ownerOpenId || user.openId !== ownerOpenId || user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Owner access required" });
  }
  return user;
}
