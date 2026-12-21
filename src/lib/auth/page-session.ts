import { redirect } from "next/navigation";
import { getCurrentSession } from "@/modules/auth/session";
import type { AuthSession } from "@/modules/auth/types";

export async function requireCmsPageSession(): Promise<AuthSession> {
  const session = await getCurrentSession();

  if (!session) {
    redirect("/login");
  }

  return session;
}

export function hasPermission(
  session: AuthSession,
  permission: string,
): boolean {
  return session.user.permissions.includes(permission);
}

export async function requireCmsPermission(
  permission: string,
): Promise<AuthSession> {
  const session = await requireCmsPageSession();

  if (!hasPermission(session, permission)) {
    redirect("/cms/forbidden");
  }

  return session;
}
