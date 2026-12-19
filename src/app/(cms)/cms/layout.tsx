import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireCmsPageSession } from "@/lib/auth/page-session";
import { CmsShell } from "@/components/cms/cms-shell";

export const instant = false;

export const metadata: Metadata = {
  title: {
    default: "CMS",
    template: "%s — CMS GKJW Jemaat Mulyorejo",
  },
};

export default async function CmsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireCmsPageSession();

  return (
    <CmsShell
      permissions={session.user.permissions}
      user={{
        fullName: session.user.fullName,
        username: session.user.username,
      }}
    >
      {children}
    </CmsShell>
  );
}
