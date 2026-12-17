import type { NavigationLinkType } from "./schemas";

const MIN_CONTRAST_RATIO = 4.5;
const JAKARTA_YEAR = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
});

export function isValidNavigationUrl(
  linkType: NavigationLinkType,
  value: string,
): boolean {
  const url = value.trim();

  if (url.length === 0 || url.length > 500 || /\s/.test(url)) {
    return false;
  }

  if (linkType === "INTERNAL") {
    if (!url.startsWith("/") || url.startsWith("//")) {
      return false;
    }

    return url !== "/cms" && !url.startsWith("/cms/");
  }

  if (!url.startsWith("https://")) {
    return false;
  }

  try {
    const parsed = new URL(url);

    return parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function hexToRgb(value: string): [number, number, number] | null {
  if (!/^#[0-9A-Fa-f]{6}$/.test(value)) {
    return null;
  }

  return [
    Number.parseInt(value.slice(1, 3), 16),
    Number.parseInt(value.slice(3, 5), 16),
    Number.parseInt(value.slice(5, 7), 16),
  ];
}

function relativeLuminance([red, green, blue]: [number, number, number]): number {
  const channels = [red, green, blue].map((channel) => {
    const value = channel / 255;

    return value <= 0.04045
      ? value / 12.92
      : ((value + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatioWithWhite(hex: string): number {
  const rgb = hexToRgb(hex);

  if (!rgb) {
    return 0;
  }

  const luminance = relativeLuminance(rgb);

  return (1.05) / (luminance + 0.05);
}

export function hasSufficientContrast(hex: string): boolean {
  return contrastRatioWithWhite(hex) >= MIN_CONTRAST_RATIO;
}

export function effectiveAnnouncementStatus(
  item: { isActive: boolean; startsAt: Date; endsAt: Date | null },
  now: Date = new Date(),
): "ACTIVE" | "SCHEDULED" | "EXPIRED" | "INACTIVE" {
  if (!item.isActive) {
    return "INACTIVE";
  }

  if (item.startsAt.getTime() > now.getTime()) {
    return "SCHEDULED";
  }

  if (item.endsAt && item.endsAt.getTime() <= now.getTime()) {
    return "EXPIRED";
  }

  return "ACTIVE";
}

export function isAnnouncementPublic(
  item: { isActive: boolean; startsAt: Date; endsAt: Date | null },
  now: Date = new Date(),
): boolean {
  return effectiveAnnouncementStatus(item, now) === "ACTIVE";
}

export function resolveEffectiveThemeId(
  themes: Array<{
    id: string;
    forceActive: boolean;
    isEnabled: boolean;
    startsAt: Date | null;
    endsAt: Date | null;
  }>,
  now: Date = new Date(),
): string | null {
  const forced = themes.find((theme) => theme.forceActive);

  if (forced) {
    return forced.id;
  }

  const scheduled = themes
    .filter(
      (theme) =>
        theme.isEnabled &&
        theme.startsAt !== null &&
        theme.endsAt !== null &&
        theme.startsAt.getTime() <= now.getTime() &&
        theme.endsAt.getTime() > now.getTime(),
    )
    .sort((left, right) => {
      return (right.startsAt?.getTime() ?? 0) - (left.startsAt?.getTime() ?? 0);
    })[0];

  return scheduled?.id ?? null;
}

export function replaceCopyrightYear(
  value: string | null,
  now: Date = new Date(),
): string | null {
  if (value === null) {
    return null;
  }

  const year = JAKARTA_YEAR.format(now);

  return value.replaceAll("{year}", year);
}
