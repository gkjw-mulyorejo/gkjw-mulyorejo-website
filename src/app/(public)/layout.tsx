import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { readPublicSiteConfig } from "@/modules/website-config/service";

export async function generateMetadata(): Promise<Metadata> {
  const config = await readPublicSiteConfig();
  const { settings } = config;

  return {
    title: {
      default: settings.seo.title,
      template: `%s — ${settings.churchName}`,
    },
    description: settings.seo.description ?? undefined,
    icons: settings.faviconUrl ? { icon: settings.faviconUrl } : undefined,
    openGraph: {
      title: settings.seo.title,
      description: settings.seo.description ?? undefined,
      images: settings.seo.ogImage ? [settings.seo.ogImage] : undefined,
      locale: "id_ID",
      type: "website",
    },
  };
}

export default async function PublicLayout({
  children,
}: {
  children: ReactNode;
}) {
  const config = await readPublicSiteConfig();
  const { settings, theme } = config;
  const themeStyle = theme
    ? ({
        "--accent": theme.primaryColor,
        "--accent-foreground": "#ffffff",
        "--surface": theme.surfaceColor,
      } as CSSProperties)
    : undefined;

  return (
    <div
      className="flex min-h-dvh flex-col bg-surface"
      style={themeStyle}
    >
      <a
        href="#konten-utama"
        className="sr-only rounded-control bg-accent px-4 py-2 text-sm font-medium text-accent-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      >
        Lewati ke konten utama
      </a>
      <AnnouncementBar announcements={config.announcements} />
      <Suspense
        fallback={
          <div
            aria-hidden="true"
            className="h-16 border-b border-border bg-surface lg:h-20"
          />
        }
      >
        <PublicHeader
          churchName={settings.churchName}
          logoUrl={settings.logoUrl}
          logoAltText={settings.logoAltText}
          items={config.navigation.header}
        />
      </Suspense>
      <main id="konten-utama" className="flex-1">
        {children}
      </main>
      <PublicFooter
        churchName={settings.churchName}
        footerAbout={settings.footerAbout}
        footerCopyright={settings.footerCopyright}
        address={settings.address}
        email={settings.email}
        phone={settings.phone}
        socialLinks={settings.socialLinks}
        groups={config.navigation.footer}
      />
    </div>
  );
}
