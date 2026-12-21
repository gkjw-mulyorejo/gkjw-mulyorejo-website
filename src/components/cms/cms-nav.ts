import {
  FileText,
  History,
  LayoutDashboard,
  MonitorSmartphone,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export type CmsNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  permission?: string;
};

export type CmsNavSection = {
  label: string;
  items: CmsNavItem[];
};

export const cmsNavSections: CmsNavSection[] = [
  {
    label: "Utama",
    items: [
      {
        label: "Dashboard",
        href: "/cms/dashboard",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "Publikasi",
    items: [
      {
        label: "Konten",
        href: "/cms/content",
        icon: FileText,
        permission: "content.read",
      },
    ],
  },
  {
    label: "Akun",
    items: [
      {
        label: "Profil & Keamanan",
        href: "/cms/profile/security",
        icon: ShieldCheck,
      },
      {
        label: "Sesi Aktif",
        href: "/cms/profile/sessions",
        icon: MonitorSmartphone,
      },
      {
        label: "Riwayat Login",
        href: "/cms/profile/login-history",
        icon: History,
      },
    ],
  },
];

export function filterCmsNav(
  sections: CmsNavSection[],
  permissions: string[],
): CmsNavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.permission || permissions.includes(item.permission),
      ),
    }))
    .filter((section) => section.items.length > 0);
}
