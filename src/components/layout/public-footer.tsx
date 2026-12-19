import Link from "next/link";

type FooterGroup = {
  label: string;
  links: Array<{
    id: string;
    label: string;
    url: string;
    target: string;
  }>;
};

type SocialLink = { platform: string; url: string };

const SOCIAL_LABEL: Record<string, string> = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  YOUTUBE: "YouTube",
  TIKTOK: "TikTok",
  WHATSAPP: "WhatsApp",
  X: "X",
};

export function PublicFooter({
  churchName,
  footerAbout,
  footerCopyright,
  address,
  email,
  phone,
  socialLinks,
  groups,
}: {
  churchName: string;
  footerAbout: string | null;
  footerCopyright: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  socialLinks: SocialLink[];
  groups: FooterGroup[];
}) {
  return (
    <footer className="border-t border-border bg-brand-cream text-brand-darkbrown">
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[1.4fr_repeat(3,minmax(0,1fr))]">
        <div>
          <p className="font-display text-2xl leading-tight">{churchName}</p>
          {footerAbout ? (
            <p className="mt-3 max-w-sm text-sm leading-6 text-brand-darkbrown/80">
              {footerAbout}
            </p>
          ) : null}
          {address ? (
            <p className="mt-4 text-sm leading-6 text-brand-darkbrown/80">
              {address}
            </p>
          ) : null}
          <div className="mt-3 flex flex-col gap-1 text-sm">
            {phone ? (
              <a
                href={`tel:${phone.replace(/[^+\d]/g, "")}`}
                className="underline-offset-4 hover:underline"
              >
                {phone}
              </a>
            ) : null}
            {email ? (
              <a
                href={`mailto:${email}`}
                className="underline-offset-4 hover:underline"
              >
                {email}
              </a>
            ) : null}
          </div>
          {socialLinks.length > 0 ? (
            <ul className="mt-4 flex flex-wrap gap-3 text-sm">
              {socialLinks.map((link) => (
                <li key={`${link.platform}-${link.url}`}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4"
                  >
                    {SOCIAL_LABEL[link.platform] ?? link.platform}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {groups.map((group) => (
          <div key={group.label}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-darkbrown/70">
              {group.label}
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {group.links.map((link) => (
                <li key={link.id}>
                  {link.target === "BLANK" ? (
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline-offset-4 hover:underline"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <Link
                      href={link.url}
                      className="underline-offset-4 hover:underline"
                    >
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-brand-darkbrown/10">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-brand-darkbrown/75 sm:flex-row sm:items-center sm:justify-between">
          <p>{footerCopyright ?? `© ${churchName}`}</p>
          <Link href="/login" className="underline-offset-4 hover:underline">
            Masuk ke CMS
          </Link>
        </div>
      </div>
    </footer>
  );
}
