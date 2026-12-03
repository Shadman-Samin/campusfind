import { users } from "../db/schema";

export const reporterFields = {
  reporterName: users.name,
  reporterEmail: users.email,
  reporterStudentId: users.studentId,
};

type ReportIdentity = {
  userId: string;
  anonymous?: boolean;
  reporterName?: string | null;
  reporterEmail?: string | null;
  reporterStudentId?: string | null;
};

export function reporterIdentity(item: ReportIdentity, viewerId?: string | null, viewerRole?: string) {
  const staff = Boolean(viewerId && viewerRole === "staff");
  const isOwn = Boolean(viewerId && viewerId === item.userId);
  return {
    anonymous: Boolean(item.anonymous),
    isOwn,
    userId: !item.anonymous || isOwn || staff ? item.userId : undefined,
    reporter: item.anonymous && !staff ? null : {
      name: item.reporterName || "Campus member",
      ...(staff ? { id: item.userId, email: item.reporterEmail || "", studentId: item.reporterStudentId || "" } : {}),
    },
  };
}
