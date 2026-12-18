import type { AuthSession } from "@/modules/auth/types";

export type ReportActor = {
  id: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  scopes: Array<{
    type: "ALL" | "COMMISSION" | "OWN";
    commissionId: string | null;
  }>;
  status?: "PENDING_ACTIVATION" | "ACTIVE" | "INACTIVE";
};

export type ReportScope = {
  all: boolean;
  commissionIds: string[];
};

export function toReportActor(session: AuthSession): ReportActor {
  return {
    id: session.user.id,
    fullName: session.user.fullName,
    roles: session.user.roles,
    permissions: session.user.permissions,
    scopes: session.user.scopes,
    status: session.user.status,
  };
}

export function getReportScope(actor: ReportActor): ReportScope {
  if (actor.roles.includes("super_admin")) {
    return { all: true, commissionIds: [] };
  }

  const all = actor.scopes.some((scope) => scope.type === "ALL");
  const commissionIds = [
    ...new Set(
      actor.scopes
        .filter((scope) => scope.type === "COMMISSION" && scope.commissionId)
        .map((scope) => scope.commissionId as string),
    ),
  ];

  return { all, commissionIds };
}

export function hasPermission(actor: ReportActor, permission: string): boolean {
  return actor.roles.includes("super_admin") || actor.permissions.includes(permission);
}
