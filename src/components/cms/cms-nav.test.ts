import { describe, expect, it } from "vitest";
import { LayoutDashboard } from "lucide-react";
import { filterCmsNav, type CmsNavSection } from "./cms-nav";

const sections: CmsNavSection[] = [
  {
    label: "Utama",
    items: [{ label: "Dashboard", href: "/cms/dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Konten",
    items: [
      {
        label: "Konten",
        href: "/cms/content",
        icon: LayoutDashboard,
        permission: "content.read",
      },
    ],
  },
];

describe("filterCmsNav", () => {
  it("renders items without permission for every user", () => {
    expect(filterCmsNav(sections, [])).toEqual([sections[0]]);
  });

  it("renders permission-gated items only when the permission is present", () => {
    const filtered = filterCmsNav(sections, ["content.read"]);

    expect(filtered.map((section) => section.label)).toEqual(["Utama", "Konten"]);
    expect(filtered[1].items[0].href).toBe("/cms/content");
  });
});
