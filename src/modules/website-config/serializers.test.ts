import { describe, expect, it } from "vitest";
import {
  buildNavigationTree,
  toFooterGroups,
  toPublicSiteConfig,
  type AnnouncementLike,
  type NavigationItemLike,
  type WebsiteSettingsLike,
} from "./serializers";

const createdAt = new Date("2026-11-01T00:00:00Z");

function nav(overrides: Partial<NavigationItemLike>): NavigationItemLike {
  return {
    id: "nav",
    location: "HEADER",
    parentId: null,
    groupLabel: null,
    groupOrder: 0,
    label: "Menu",
    linkType: "INTERNAL",
    url: "/",
    target: "SELF",
    sortOrder: 0,
    isActive: true,
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
}

const settings: WebsiteSettingsLike = {
  id: 1,
  churchName: "GKJW Jemaat Mulyorejo",
  tagline: "Bersekutu",
  description: "Deskripsi",
  logoUrl: "https://example.com/logo.png",
  logoAltText: "Logo",
  faviconUrl: null,
  address: null,
  phone: null,
  whatsapp: null,
  email: null,
  mapUrl: null,
  socialLinks: [],
  footerAbout: "Tentang",
  footerCopyright: "© {year} GKJW",
  metaTitle: null,
  metaDescription: null,
  ogImageUrl: null,
  timezone: "Asia/Jakarta",
  updatedAt: createdAt,
};

describe("Website config serializers", () => {
  it("builds a two-level tree and hides inactive children of inactive parents", () => {
    const rows = [
      nav({ id: "root", label: "Tentang", sortOrder: 1 }),
      nav({ id: "child", parentId: "root", label: "Profil", url: "/profil" }),
      nav({ id: "inactive", label: "Lama", url: "/lama", isActive: false }),
      nav({ id: "hidden-child", parentId: "inactive", label: "Anak" }),
    ];

    const full = buildNavigationTree(rows, true);
    expect(full).toHaveLength(2);
    expect(full[0].children).toHaveLength(1);

    const active = buildNavigationTree(rows, false);
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe("root");
  });

  it("hides footer groups without active links in public mode", () => {
    const rows = [
      nav({ id: "group", location: "FOOTER", groupLabel: "Tentang", label: "Tentang" }),
      nav({ id: "link", location: "FOOTER", parentId: "group", groupLabel: "Tentang", label: "Profil" }),
      nav({ id: "empty-group", location: "FOOTER", groupLabel: "Kosong", label: "Kosong", groupOrder: 1, sortOrder: 1 }),
    ];

    expect(toFooterGroups(rows, true)).toHaveLength(2);
    const publicGroups = toFooterGroups(rows, false);
    expect(publicGroups).toHaveLength(1);
    expect(publicGroups[0].links).toHaveLength(1);
  });

  it("builds public config with SEO fallback, year replacement, and active theme", () => {
    const now = new Date("2026-12-10T00:00:00Z");
    const announcements: AnnouncementLike[] = [
      {
        id: "ann",
        message: "Ibadah Natal",
        linkLabel: "Detail",
        linkUrl: "/berita/natal",
        linkType: "INTERNAL",
        startsAt: new Date("2026-12-01T00:00:00Z"),
        endsAt: null,
        isActive: true,
        sortOrder: 0,
        createdAt,
        updatedAt: createdAt,
      },
    ];
    const config = toPublicSiteConfig({
      settings,
      navigation: [
        nav({ id: "header-home", label: "Beranda" }),
        nav({ id: "footer-group", location: "FOOTER", groupLabel: "Tentang", label: "Tentang" }),
        nav({ id: "footer-profil", location: "FOOTER", parentId: "footer-group", groupLabel: "Tentang", label: "Profil", url: "/profil" }),
      ],
      announcements,
      themes: [
        {
          id: "theme",
          name: "Advent",
          slug: "advent",
          description: null,
          primaryColor: "#4C1D95",
          accentColor: "#C4B5FD",
          surfaceColor: "#FAF5FF",
          heroImageUrl: "https://example.com/hero.jpg",
          heroAltText: "Hero advent",
          startsAt: new Date("2026-12-01T00:00:00Z"),
          endsAt: new Date("2026-12-31T00:00:00Z"),
          isEnabled: true,
          forceActive: false,
          activatedAt: null,
          createdAt,
          updatedAt: createdAt,
        },
      ],
      now,
    });

    expect(config.settings.seo).toEqual({
      title: "GKJW Jemaat Mulyorejo",
      description: "Bersekutu",
      ogImage: "https://example.com/hero.jpg",
    });
    expect(config.settings.footerCopyright).toBe("© 2026 GKJW");
    expect(config.navigation.footer[0].links[0].label).toBe("Profil");
    expect(config.theme?.slug).toBe("advent");
    expect(config.announcements[0].message).toBe("Ibadah Natal");
  });
});
