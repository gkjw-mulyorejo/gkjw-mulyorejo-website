"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { slugifyContentTitle, type ContentStatus, type ContentType } from "@/modules/content/schemas";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/cms/confirm-dialog";
import { Dialog } from "@/components/cms/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  CONTENT_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
} from "../labels";
import { ContentStatusBadge } from "./badges";
import { ContentMediaPanel } from "./content-media-panel";
import type {
  ContentSaveResult,
  EditorCategory,
  EditorContent,
  EditorEvent,
  EditorTag,
} from "../editor-types";

type FormValues = {
  type: ContentType;
  categoryId: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  tagIds: string[];
  eventId: string;
  isFeatured: boolean;
  metaTitle: string;
  metaDescription: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
};

type FieldErrors = Partial<Record<keyof FormValues, string>>;

type LocalDraft = {
  savedAt: number;
  values: FormValues;
};

type ContentDetailResponse = {
  id: string;
  status: ContentStatus;
  updatedAt: string;
};

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_TAGS = 10;

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function initialFormValues(
  initial: EditorContent | null,
  categories: EditorCategory[],
): FormValues {
  if (initial) {
    return {
      type: initial.type,
      categoryId: initial.categoryId,
      title: initial.title,
      slug: initial.slug,
      excerpt: initial.excerpt ?? "",
      body: initial.body,
      tagIds: initial.tagIds,
      eventId: initial.eventId ?? "",
      isFeatured: initial.isFeatured,
      metaTitle: initial.metaTitle ?? "",
      metaDescription: initial.metaDescription ?? "",
      ogTitle: initial.ogTitle ?? "",
      ogDescription: initial.ogDescription ?? "",
      ogImageUrl: initial.ogImageUrl ?? "",
    };
  }

  return {
    type: "NEWS",
    categoryId: categories.find((category) => category.isActive)?.id ?? "",
    title: "",
    slug: "",
    excerpt: "",
    body: "",
    tagIds: [],
    eventId: "",
    isFeatured: false,
    metaTitle: "",
    metaDescription: "",
    ogTitle: "",
    ogDescription: "",
    ogImageUrl: "",
  };
}

function validateForm(form: FormValues): FieldErrors {
  const errors: FieldErrors = {};
  const title = form.title.trim();
  const slug = form.slug.trim();

  if (title.length < 5 || title.length > 150) {
    errors.title = "Judul wajib diisi (5–150 karakter).";
  }

  if (slug.length < 3 || slug.length > 120 || !SLUG_PATTERN.test(slug)) {
    errors.slug = "Slug tidak valid atau sudah dipakai.";
  }

  if (!form.categoryId) {
    errors.categoryId = "Kategori wajib dipilih.";
  }

  if (form.body.length < 50) {
    errors.body = "Isi konten wajib diisi (minimal 50 karakter).";
  } else if (form.body.length > 50_000) {
    errors.body = "Isi konten maksimal 50.000 karakter.";
  }

  if (form.excerpt.length > 300) {
    errors.excerpt = "Ringkasan maksimal 300 karakter.";
  }

  if (form.metaTitle.length > 60) {
    errors.metaTitle = "Meta title maksimal 60 karakter.";
  }

  if (form.metaDescription.length > 160) {
    errors.metaDescription = "Meta description maksimal 160 karakter.";
  }

  if (form.ogTitle.length > 70) {
    errors.ogTitle = "OG title maksimal 70 karakter.";
  }

  if (form.ogDescription.length > 200) {
    errors.ogDescription = "OG description maksimal 200 karakter.";
  }

  if (
    form.ogImageUrl.trim() &&
    !form.ogImageUrl.trim().startsWith("https://")
  ) {
    errors.ogImageUrl = "URL gambar Open Graph tidak valid.";
  }

  return errors;
}

export function ContentEditor({
  mode,
  initial,
  categories,
  tags,
  events,
  canPublish,
  canArchive,
  canCreateMedia,
}: {
  mode: "create" | "edit";
  initial: EditorContent | null;
  categories: EditorCategory[];
  tags: EditorTag[];
  events: EditorEvent[];
  canPublish: boolean;
  canArchive: boolean;
  canCreateMedia: boolean;
}) {
  const router = useRouter();
  const storageKey = `gkjw:content-editor:${initial?.id ?? "new"}`;
  const uid = useId();
  const fid = (value: string) => `${uid}-${value}`;
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const [form, setForm] = useState<FormValues>(() =>
    initialFormValues(initial, categories),
  );
  const [contentId, setContentId] = useState<string | null>(initial?.id ?? null);
  const [status, setStatus] = useState<ContentStatus>(
    initial?.status ?? "DRAFT",
  );
  const [updatedAt, setUpdatedAt] = useState<string | null>(
    initial?.updatedAt ?? null,
  );
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [tab, setTab] = useState<"write" | "preview">("write");
  const [mobileTab, setMobileTab] = useState<"content" | "settings">("content");
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [cancelScheduleOpen, setCancelScheduleOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveReason, setArchiveReason] = useState("");
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [draftDismissed, setDraftDismissed] = useState(false);
  const [draftCheckedAt, setDraftCheckedAt] = useState<number | null>(null);
  const draftRaw = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return window.localStorage.getItem(storageKey);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const draftRestore = useMemo<LocalDraft | null>(() => {
    if (!draftRaw || draftDismissed) {
      return null;
    }

    try {
      const parsed = JSON.parse(draftRaw) as Partial<LocalDraft>;

      if (typeof parsed.savedAt === "number" && parsed.values) {
        return {
          savedAt: parsed.savedAt,
          values: {
            ...initialFormValues(initial, categories),
            ...parsed.values,
          },
        };
      }
    } catch {
      // Draf lokal rusak diabaikan.
    }

    return null;
  }, [categories, draftDismissed, draftRaw, initial]);
  const activeDraft =
    draftRestore &&
    draftCheckedAt !== null &&
    draftCheckedAt - draftRestore.savedAt < DRAFT_TTL_MS
      ? draftRestore
      : null;

  const readOnly =
    status === "ARCHIVED" || (status === "PUBLISHED" && !canPublish);
  const busy = pending !== null;

  useEffect(() => {
    const timer = window.setTimeout(() => setDraftCheckedAt(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!dirty) {
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({ savedAt: Date.now(), values: form }),
        );
      } catch {
        // Penyimpanan lokal tidak tersedia.
      }
    }, 500);

    return () => window.clearTimeout(timer);
  }, [dirty, form, storageKey]);

  useEffect(() => {
    if (!dirty) {
      return;
    }

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  function removeStoredDraft() {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Penyimpanan lokal tidak tersedia.
    }
  }

  function clearLocalDraft() {
    removeStoredDraft();
    setDraftDismissed(true);
    setDirty(false);
  }

  function updateField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true);
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  }

  function handleTitleChange(value: string) {
    setForm((current) => ({
      ...current,
      title: value,
      slug:
        !slugTouched && mode === "create"
          ? slugifyContentTitle(value)
          : current.slug,
    }));
    setDirty(true);
    setFieldErrors((current) => ({ ...current, title: undefined }));
  }

  function handleRestoreDraft() {
    if (!activeDraft) {
      return;
    }

    removeStoredDraft();
    setForm(activeDraft.values);
    setDirty(true);
    setDraftDismissed(true);
    setNotice("Draf lokal dipulihkan.");
  }

  function handleDiscardDraft() {
    removeStoredDraft();
    setDraftDismissed(true);
    setDirty(false);
  }

  function insertMarkdown(prefix: string, suffix = "", placeholder = "teks") {
    const element = bodyRef.current;
    const start = element?.selectionStart ?? form.body.length;
    const end = element?.selectionEnd ?? start;
    const selected = form.body.slice(start, end) || placeholder;
    const next = `${form.body.slice(0, start)}${prefix}${selected}${suffix}${form.body.slice(end)}`;

    updateField("body", next);

    if (element) {
      window.requestAnimationFrame(() => {
        element.focus();
        const cursor = start + prefix.length;
        element.setSelectionRange(cursor, cursor + selected.length);
      });
    }
  }

  function toggleTag(tagId: string) {
    setForm((current) => {
      if (current.tagIds.includes(tagId)) {
        return {
          ...current,
          tagIds: current.tagIds.filter((id) => id !== tagId),
        };
      }

      if (current.tagIds.length >= MAX_TAGS) {
        return current;
      }

      return { ...current, tagIds: [...current.tagIds, tagId] };
    });
    setDirty(true);
  }

  async function loadPreview() {
    if (!contentId) {
      return;
    }

    setPreviewLoading(true);
    setPreviewError(null);

    try {
      const result = await apiFetch<{ html: string }>(
        `/api/v1/content/${contentId}/preview`,
      );
      setPreviewHtml(result.data.html);
    } catch (caught) {
      setPreviewError(
        caught instanceof ApiClientError
          ? caught.message
          : "Gagal memuat pratinjau. Coba lagi.",
      );
    } finally {
      setPreviewLoading(false);
    }
  }

  function openPreviewTab() {
    setTab("preview");

    if (!previewHtml && contentId) {
      void loadPreview();
    }
  }

  function readError(caught: unknown, fallback: string) {
    return caught instanceof ApiClientError ? caught.message : fallback;
  }

  async function ensureSaved(): Promise<ContentSaveResult | null> {
    const errors = validateForm(form);

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError("Periksa kembali isian formulir.");
      return null;
    }

    const basePayload = {
      type: form.type,
      categoryId: form.categoryId,
      title: form.title.trim(),
      slug: form.slug.trim(),
      excerpt: form.excerpt.trim() || null,
      body: form.body,
      eventId: form.eventId || null,
      tagIds: form.tagIds,
      isFeatured: form.isFeatured,
    };

    if (!contentId) {
      const response = await apiFetch<ContentDetailResponse>(
        "/api/v1/content",
        { method: "POST", body: basePayload },
      );
      const result: ContentSaveResult = {
        id: response.data.id,
        updatedAt: response.data.updatedAt,
        status: response.data.status,
      };
      setContentId(result.id);
      setUpdatedAt(result.updatedAt);
      setStatus(result.status);
      clearLocalDraft();
      return result;
    }

    if (!updatedAt) {
      throw new Error("Versi konten tidak diketahui.");
    }

    const response = await apiFetch<ContentDetailResponse>(
      `/api/v1/content/${contentId}`,
      {
        method: "PATCH",
        body: {
          ...basePayload,
          metaTitle: form.metaTitle.trim() || null,
          metaDescription: form.metaDescription.trim() || null,
          ogTitle: form.ogTitle.trim() || null,
          ogDescription: form.ogDescription.trim() || null,
          ogImageUrl: form.ogImageUrl.trim() || null,
          expectedUpdatedAt: updatedAt,
        },
      },
    );
    const result: ContentSaveResult = {
      id: response.data.id,
      updatedAt: response.data.updatedAt,
      status: response.data.status,
    };
    setUpdatedAt(result.updatedAt);
    setStatus(result.status);
    clearLocalDraft();
    return result;
  }

  async function handleSaveDraft() {
    if (busy) {
      return;
    }

    setPending("save");
    setError(null);
    setNotice(null);
    const wasNew = !contentId;

    try {
      const result = await ensureSaved();

      if (!result) {
        return;
      }

      if (wasNew) {
        router.replace(`/cms/content/${result.id}/edit`);
      } else {
        setNotice("Perubahan berhasil disimpan.");
        router.refresh();
      }
    } catch (caught) {
      setError(readError(caught, "Gagal menyimpan konten. Coba lagi."));
    } finally {
      setPending(null);
    }
  }

  async function handlePublish() {
    if (busy) {
      return;
    }

    setPending("publish");
    setError(null);
    setNotice(null);
    const wasNew = !contentId;

    try {
      const saved = await ensureSaved();

      if (!saved) {
        return;
      }

      const response = await apiFetch<ContentDetailResponse>(
        `/api/v1/content/${saved.id}/publish`,
        {
          method: "POST",
          body: { expectedUpdatedAt: saved.updatedAt, publishedAt: null },
        },
      );
      setUpdatedAt(response.data.updatedAt);
      setStatus(response.data.status);
      setNotice("Konten berhasil diterbitkan.");

      if (wasNew) {
        router.replace(`/cms/content/${saved.id}`);
      } else {
        router.refresh();
      }
    } catch (caught) {
      setError(readError(caught, "Gagal menerbitkan konten. Coba lagi."));
    } finally {
      setPending(null);
    }
  }

  async function handleScheduleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) {
      return;
    }

    setScheduleError(null);

    if (!scheduleAt) {
      setScheduleError("Jadwal terbit wajib diisi.");
      return;
    }

    const scheduledAt = new Date(`${scheduleAt}:00+07:00`);

    if (Number.isNaN(scheduledAt.getTime())) {
      setScheduleError("Jadwal terbit tidak valid.");
      return;
    }

    setPending("schedule");
    setError(null);
    setNotice(null);
    const wasNew = !contentId;

    try {
      const saved = await ensureSaved();

      if (!saved) {
        setScheduleOpen(false);
        return;
      }

      const response = await apiFetch<ContentDetailResponse>(
        `/api/v1/content/${saved.id}/schedule`,
        {
          method: "POST",
          body: {
            scheduledAt: scheduledAt.toISOString(),
            expectedUpdatedAt: saved.updatedAt,
          },
        },
      );
      setUpdatedAt(response.data.updatedAt);
      setStatus(response.data.status);
      setScheduleOpen(false);
      setScheduleAt("");
      setNotice("Konten berhasil dijadwalkan.");

      if (wasNew) {
        router.replace(`/cms/content/${saved.id}/edit`);
      } else {
        router.refresh();
      }
    } catch (caught) {
      setScheduleError(
        readError(caught, "Gagal menjadwalkan konten. Coba lagi."),
      );
    } finally {
      setPending(null);
    }
  }

  async function handleCancelSchedule() {
    if (busy || !contentId || !updatedAt) {
      return;
    }

    setPending("cancel-schedule");
    setError(null);
    setNotice(null);

    try {
      const response = await apiFetch<ContentDetailResponse>(
        `/api/v1/content/${contentId}/cancel-schedule`,
        {
          method: "POST",
          body: { expectedUpdatedAt: updatedAt },
        },
      );
      setUpdatedAt(response.data.updatedAt);
      setStatus(response.data.status);
      setCancelScheduleOpen(false);
      setNotice("Jadwal terbit dibatalkan.");
      router.refresh();
    } catch (caught) {
      setCancelScheduleOpen(false);
      setError(readError(caught, "Gagal membatalkan jadwal. Coba lagi."));
    } finally {
      setPending(null);
    }
  }

  async function handleArchiveSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) {
      return;
    }

    const reason = archiveReason.trim();

    if (reason.length < 10 || reason.length > 300) {
      setArchiveError("Alasan pengarsipan wajib diisi (10–300 karakter).");
      return;
    }

    setPending("archive");
    setError(null);
    setNotice(null);
    const wasNew = !contentId;

    try {
      const saved = await ensureSaved();

      if (!saved) {
        setArchiveOpen(false);
        return;
      }

      const response = await apiFetch<ContentDetailResponse>(
        `/api/v1/content/${saved.id}/archive`,
        {
          method: "POST",
          body: { reason, expectedUpdatedAt: saved.updatedAt },
        },
      );
      setUpdatedAt(response.data.updatedAt);
      setStatus(response.data.status);
      setArchiveOpen(false);
      setArchiveReason("");
      setNotice("Konten diarsipkan.");

      if (wasNew) {
        router.replace(`/cms/content/${saved.id}`);
      } else {
        router.refresh();
      }
    } catch (caught) {
      setArchiveError(
        readError(caught, "Gagal mengarsipkan konten. Coba lagi."),
      );
    } finally {
      setPending(null);
    }
  }

  const activeTags = useMemo(() => new Set(form.tagIds), [form.tagIds]);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {error ? <Alert variant="danger">{error}</Alert> : null}
        {notice ? (
          <Alert variant="success" role="status">
            {notice}
          </Alert>
        ) : null}
        {activeDraft ? (
          <Alert variant="info" role="status" className="items-start justify-between">
            <div className="space-y-1">
              <p>
                Ada draf lokal yang belum disimpan (
                {formatDateTime(new Date(activeDraft.savedAt).toISOString())}).
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={handleRestoreDraft}>
                  Pulihkan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleDiscardDraft}
                >
                  Buang
                </Button>
              </div>
            </div>
          </Alert>
        ) : null}
        {status === "PUBLISHED" && !canPublish ? (
          <Alert variant="warning" role="status">
            Konten terbit hanya dapat diubah oleh pengguna dengan izin
            publikasi. Isian ditampilkan hanya-baca.
          </Alert>
        ) : null}
        {status === "ARCHIVED" ? (
          <Alert variant="warning" role="status">
            Konten sudah diarsipkan dan tidak dapat diubah.
          </Alert>
        ) : null}
      </div>

      <div className="flex gap-2 lg:hidden" role="tablist" aria-label="Bagian editor">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "content"}
          onClick={() => setMobileTab("content")}
          className={cn(
            "h-9 rounded-control px-3 text-sm font-medium",
            mobileTab === "content"
              ? "bg-accent text-accent-foreground"
              : "border border-border bg-surface text-text",
          )}
        >
          Isi Konten
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === "settings"}
          onClick={() => setMobileTab("settings")}
          className={cn(
            "h-9 rounded-control px-3 text-sm font-medium",
            mobileTab === "settings"
              ? "bg-accent text-accent-foreground"
              : "border border-border bg-surface text-text",
          )}
        >
          Pengaturan
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div
          className={cn(
            "space-y-4",
            mobileTab !== "content" && "hidden lg:block",
          )}
        >
          <div className="space-y-2">
            <Label htmlFor={fid("title")}>
              Judul <span aria-hidden="true" className="text-danger">*</span>
            </Label>
            <Input
              id={fid("title")}
              value={form.title}
              onChange={(event) => handleTitleChange(event.target.value)}
              maxLength={150}
              disabled={readOnly || busy}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? fid("title-error") : undefined}
            />
            {fieldErrors.title ? (
              <p id={fid("title-error")} className="text-xs text-danger">
                {fieldErrors.title}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor={fid("slug")}>
              Slug <span aria-hidden="true" className="text-danger">*</span>
            </Label>
            <Input
              id={fid("slug")}
              value={form.slug}
              onChange={(event) => {
                setSlugTouched(true);
                updateField("slug", event.target.value);
              }}
              maxLength={120}
              readOnly={status === "PUBLISHED"}
              disabled={readOnly || busy || status === "PUBLISHED"}
              aria-invalid={Boolean(fieldErrors.slug)}
              aria-describedby={
                fieldErrors.slug ? fid("slug-error") : fid("slug-help")
              }
            />
            {fieldErrors.slug ? (
              <p id={fid("slug-error")} className="text-xs text-danger">
                {fieldErrors.slug}
              </p>
            ) : (
              <p id={fid("slug-help")} className="text-xs text-text-muted">
                {status === "PUBLISHED"
                  ? "Slug tidak dapat diubah setelah konten diterbitkan."
                  : "Dipakai di URL halaman publik. Huruf kecil, angka, dan tanda hubung."}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor={fid("excerpt")}>Ringkasan</Label>
            <Textarea
              id={fid("excerpt")}
              value={form.excerpt}
              onChange={(event) => updateField("excerpt", event.target.value)}
              maxLength={300}
              rows={3}
              disabled={readOnly || busy}
              aria-invalid={Boolean(fieldErrors.excerpt)}
            />
            <div className="flex justify-between gap-2 text-xs text-text-muted">
              {fieldErrors.excerpt ? (
                <p className="text-danger">{fieldErrors.excerpt}</p>
              ) : (
                <span>Tampil di daftar konten dan kartu beranda.</span>
              )}
              <span className="tabular-nums">{form.excerpt.length}/300</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor={fid("body")}>
                Isi Konten{" "}
                <span aria-hidden="true" className="text-danger">*</span>
              </Label>
              <div className="flex gap-1" role="tablist" aria-label="Mode editor">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "write"}
                  onClick={() => setTab("write")}
                  className={cn(
                    "h-8 rounded-control px-3 text-xs font-medium",
                    tab === "write"
                      ? "bg-surface-muted text-text"
                      : "text-text-muted hover:text-text",
                  )}
                >
                  Tulis
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "preview"}
                  onClick={openPreviewTab}
                  className={cn(
                    "h-8 rounded-control px-3 text-xs font-medium",
                    tab === "preview"
                      ? "bg-surface-muted text-text"
                      : "text-text-muted hover:text-text",
                  )}
                >
                  Pratinjau
                </button>
              </div>
            </div>

            {tab === "write" ? (
              <>
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: "Tebal", aria: "Tebal", prefix: "**", suffix: "**", text: "teks tebal" },
                    { label: "Miring", aria: "Miring", prefix: "*", suffix: "*", text: "teks miring" },
                    { label: "Judul", aria: "Judul bagian", prefix: "## ", suffix: "", text: "Judul bagian" },
                    { label: "Daftar", aria: "Daftar", prefix: "- ", suffix: "", text: "Butir daftar" },
                    { label: "Tautan", aria: "Tautan", prefix: "[", suffix: "](https://)", text: "teks tautan" },
                    { label: "Kutipan", aria: "Kutipan", prefix: "> ", suffix: "", text: "Kutipan" },
                  ].map((tool) => (
                    <button
                      key={tool.aria}
                      type="button"
                      aria-label={tool.aria}
                      disabled={readOnly || busy}
                      onClick={() => insertMarkdown(tool.prefix, tool.suffix, tool.text)}
                      className="h-8 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-text hover:bg-surface-muted disabled:opacity-50"
                    >
                      {tool.label}
                    </button>
                  ))}
                </div>
                <Textarea
                  id={fid("body")}
                  ref={bodyRef}
                  value={form.body}
                  onChange={(event) => updateField("body", event.target.value)}
                  rows={16}
                  disabled={readOnly || busy}
                  aria-invalid={Boolean(fieldErrors.body)}
                  aria-describedby={fieldErrors.body ? fid("body-error") : undefined}
                  className="min-h-[320px] font-mono text-xs leading-6"
                />
                <div className="flex justify-between gap-2 text-xs text-text-muted">
                  {fieldErrors.body ? (
                    <p id={fid("body-error")} className="text-danger">
                      {fieldErrors.body}
                    </p>
                  ) : (
                    <span className="tabular-nums">
                      {form.body.length}/50.000 karakter
                    </span>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-card border border-border bg-surface p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-text-muted">
                    Pratinjau memakai versi tersimpan.
                  </p>
                  {contentId ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void loadPreview()}
                      disabled={previewLoading}
                    >
                      {previewLoading ? "Memuat…" : "Muat ulang pratinjau"}
                    </Button>
                  ) : null}
                </div>
                {!contentId ? (
                  <p className="text-sm text-text-muted">
                    Simpan draf terlebih dahulu untuk melihat pratinjau.
                  </p>
                ) : null}
                {previewError ? (
                  <Alert variant="danger">{previewError}</Alert>
                ) : null}
                {previewLoading ? (
                  <p className="text-sm text-text-muted">Memuat pratinjau…</p>
                ) : null}
                {previewHtml && !previewLoading ? (
                  <div
                    aria-live="polite"
                    className="prose-public max-w-none"
                    dangerouslySetInnerHTML={{ __html: previewHtml }}
                  />
                ) : null}
              </div>
            )}
          </div>
        </div>

        <aside
          className={cn(
            "space-y-4",
            mobileTab !== "settings" && "hidden lg:block",
          )}
        >
          <section className="space-y-3 rounded-card border border-border bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-text">Publikasi</h2>
              <ContentStatusBadge status={status} />
            </div>
            <p className="text-sm text-text-muted">
              Status saat ini: {CONTENT_STATUS_LABELS[status]}.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={readOnly || busy}
                onClick={() => void handleSaveDraft()}
              >
                {pending === "save" ? "Menyimpan…" : "Simpan Draf"}
              </Button>
              {canPublish && (status === "DRAFT" || status === "SCHEDULED") ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={readOnly || busy}
                  onClick={() => void handlePublish()}
                >
                  {pending === "publish" ? "Menerbitkan…" : "Terbitkan"}
                </Button>
              ) : null}
              {canPublish && (status === "DRAFT" || status === "SCHEDULED") ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={readOnly || busy}
                  onClick={() => {
                    setScheduleError(null);
                    setScheduleOpen(true);
                  }}
                >
                  Jadwalkan
                </Button>
              ) : null}
              {canPublish && status === "SCHEDULED" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={readOnly || busy}
                  onClick={() => setCancelScheduleOpen(true)}
                >
                  Batalkan jadwal
                </Button>
              ) : null}
              {canArchive && status !== "ARCHIVED" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  disabled={readOnly || busy}
                  onClick={() => {
                    setArchiveError(null);
                    setArchiveOpen(true);
                  }}
                >
                  Arsipkan
                </Button>
              ) : null}
            </div>
            {contentId ? (
              <Link
                href={`/cms/content/${contentId}`}
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                Lihat detail & revisi
              </Link>
            ) : null}
          </section>

          <section className="space-y-3 rounded-card border border-border bg-surface p-4">
            <h2 className="text-base font-semibold text-text">Organisasi</h2>
            <div className="space-y-2">
              <Label htmlFor={fid("type")}>
                Tipe <span aria-hidden="true" className="text-danger">*</span>
              </Label>
              <Select
                id={fid("type")}
                value={form.type}
                onChange={(event) =>
                  updateField("type", event.target.value as ContentType)
                }
                disabled={readOnly || busy}
              >
                {Object.entries(CONTENT_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor={fid("category")}>
                Kategori{" "}
                <span aria-hidden="true" className="text-danger">*</span>
              </Label>
              <Select
                id={fid("category")}
                value={form.categoryId}
                onChange={(event) =>
                  updateField("categoryId", event.target.value)
                }
                disabled={readOnly || busy}
                aria-invalid={Boolean(fieldErrors.categoryId)}
              >
                <option value="">Pilih kategori</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                    {category.isActive ? "" : " (nonaktif)"}
                  </option>
                ))}
              </Select>
              {fieldErrors.categoryId ? (
                <p className="text-xs text-danger">{fieldErrors.categoryId}</p>
              ) : null}
            </div>
            {events.length > 0 ? (
              <div className="space-y-2">
                <Label htmlFor={fid("event")}>Event terkait (opsional)</Label>
                <Select
                  id={fid("event")}
                  value={form.eventId}
                  onChange={(event) => updateField("eventId", event.target.value)}
                  disabled={readOnly || busy}
                >
                  <option value="">Tidak ada</option>
                  {events.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.title}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-text">
                Tag (maksimal {MAX_TAGS})
              </legend>
              {tags.length === 0 ? (
                <p className="text-xs text-text-muted">
                  Belum ada tag. Tambahkan lewat halaman Tag.
                </p>
              ) : (
                <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
                  {tags.map((tag) => {
                    const selected = activeTags.has(tag.id);
                    const atLimit = !selected && form.tagIds.length >= MAX_TAGS;

                    return (
                      <label
                        key={tag.id}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-badge border px-2 py-1 text-xs",
                          selected
                            ? "border-accent bg-accent/10 text-text"
                            : "border-border text-text-muted",
                          (readOnly || busy || atLimit) &&
                            "cursor-not-allowed opacity-60",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleTag(tag.id)}
                          disabled={readOnly || busy || atLimit}
                        />
                        {tag.name}
                      </label>
                    );
                  })}
                </div>
              )}
            </fieldset>
            <label className="flex items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(event) =>
                  updateField("isFeatured", event.target.checked)
                }
                disabled={readOnly || busy}
              />
              Jadikan konten unggulan
            </label>
          </section>

          <section className="space-y-3 rounded-card border border-border bg-surface p-4">
            <h2 className="text-base font-semibold text-text">Media</h2>
            {contentId ? (
              <ContentMediaPanel
                contentId={contentId}
                media={initial?.media ?? []}
                canUpload={!readOnly && canCreateMedia}
                canManage={!readOnly}
              />
            ) : (
              <p className="text-sm text-text-muted">
                Simpan draf terlebih dahulu untuk menambahkan gambar.
              </p>
            )}
          </section>

          <section className="space-y-3 rounded-card border border-border bg-surface p-4">
            <h2 className="text-base font-semibold text-text">SEO</h2>
            <div className="space-y-2">
              <Label htmlFor={fid("meta-title")}>Meta title</Label>
              <Input
                id={fid("meta-title")}
                value={form.metaTitle}
                onChange={(event) => updateField("metaTitle", event.target.value)}
                maxLength={60}
                disabled={readOnly || busy}
                aria-invalid={Boolean(fieldErrors.metaTitle)}
              />
              <div className="flex justify-between text-xs text-text-muted">
                {fieldErrors.metaTitle ? (
                  <span className="text-danger">{fieldErrors.metaTitle}</span>
                ) : (
                  <span />
                )}
                <span className="tabular-nums">{form.metaTitle.length}/60</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor={fid("meta-description")}>
                Meta description
              </Label>
              <Textarea
                id={fid("meta-description")}
                value={form.metaDescription}
                onChange={(event) =>
                  updateField("metaDescription", event.target.value)
                }
                maxLength={160}
                rows={3}
                disabled={readOnly || busy}
                aria-invalid={Boolean(fieldErrors.metaDescription)}
              />
              <div className="flex justify-between text-xs text-text-muted">
                {fieldErrors.metaDescription ? (
                  <span className="text-danger">
                    {fieldErrors.metaDescription}
                  </span>
                ) : (
                  <span />
                )}
                <span className="tabular-nums">
                  {form.metaDescription.length}/160
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor={fid("og-title")}>OG title</Label>
              <Input
                id={fid("og-title")}
                value={form.ogTitle}
                onChange={(event) => updateField("ogTitle", event.target.value)}
                maxLength={70}
                disabled={readOnly || busy}
                aria-invalid={Boolean(fieldErrors.ogTitle)}
              />
              <div className="flex justify-between text-xs text-text-muted">
                {fieldErrors.ogTitle ? (
                  <span className="text-danger">{fieldErrors.ogTitle}</span>
                ) : (
                  <span />
                )}
                <span className="tabular-nums">{form.ogTitle.length}/70</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor={fid("og-description")}>OG description</Label>
              <Textarea
                id={fid("og-description")}
                value={form.ogDescription}
                onChange={(event) =>
                  updateField("ogDescription", event.target.value)
                }
                maxLength={200}
                rows={3}
                disabled={readOnly || busy}
                aria-invalid={Boolean(fieldErrors.ogDescription)}
              />
              <div className="flex justify-between text-xs text-text-muted">
                {fieldErrors.ogDescription ? (
                  <span className="text-danger">
                    {fieldErrors.ogDescription}
                  </span>
                ) : (
                  <span />
                )}
                <span className="tabular-nums">
                  {form.ogDescription.length}/200
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor={fid("og-image")}>OG image URL</Label>
              <Input
                id={fid("og-image")}
                type="url"
                value={form.ogImageUrl}
                onChange={(event) =>
                  updateField("ogImageUrl", event.target.value)
                }
                placeholder="https://"
                disabled={readOnly || busy}
                aria-invalid={Boolean(fieldErrors.ogImageUrl)}
              />
              {fieldErrors.ogImageUrl ? (
                <p className="text-xs text-danger">{fieldErrors.ogImageUrl}</p>
              ) : (
                <p className="text-xs text-text-muted">
                  Harus diawali https://.
                </p>
              )}
            </div>
          </section>
        </aside>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-2 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <Link
          href={contentId ? `/cms/content/${contentId}` : "/cms/content"}
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          Batal
        </Link>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            disabled={readOnly || busy}
            onClick={() => void handleSaveDraft()}
          >
            {pending === "save" ? "Menyimpan…" : "Simpan Draf"}
          </Button>
          {canPublish && (status === "DRAFT" || status === "SCHEDULED") ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={readOnly || busy}
              onClick={() => void handlePublish()}
            >
              {pending === "publish" ? "Menerbitkan…" : "Terbitkan"}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="hidden justify-between gap-2 lg:flex">
        <Link
          href={contentId ? `/cms/content/${contentId}` : "/cms/content"}
          className={buttonVariants({ variant: "secondary" })}
        >
          Batal
        </Link>
        <div className="flex gap-2">
          <Button
            type="button"
            disabled={readOnly || busy}
            onClick={() => void handleSaveDraft()}
          >
            {pending === "save" ? "Menyimpan…" : "Simpan Draf"}
          </Button>
        </div>
      </div>

      <Dialog
        open={scheduleOpen}
        title="Jadwalkan Terbit"
        description="Konten akan terbit otomatis pada waktu yang dipilih (WIB)."
        busy={pending === "schedule"}
        onClose={() => setScheduleOpen(false)}
      >
        <form onSubmit={handleScheduleSubmit} noValidate className="space-y-4">
          {scheduleError ? <Alert variant="danger">{scheduleError}</Alert> : null}
          <div className="space-y-2">
            <Label htmlFor={fid("schedule-at")}>
              Waktu terbit (WIB){" "}
              <span aria-hidden="true" className="text-danger">*</span>
            </Label>
            <Input
              id={fid("schedule-at")}
              type="datetime-local"
              value={scheduleAt}
              onChange={(event) => setScheduleAt(event.target.value)}
              disabled={pending === "schedule"}
              required
            />
            <p className="text-xs text-text-muted">
              Minimal 5 menit dari sekarang.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setScheduleOpen(false)}
              disabled={pending === "schedule"}
            >
              Batal
            </Button>
            <Button type="submit" disabled={pending === "schedule"}>
              {pending === "schedule" ? "Menjadwalkan…" : "Jadwalkan"}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={cancelScheduleOpen}
        title="Batalkan jadwal terbit?"
        description="Konten akan dikembalikan ke status draf."
        confirmLabel="Batalkan jadwal"
        pending={pending === "cancel-schedule"}
        onConfirm={() => void handleCancelSchedule()}
        onCancel={() => setCancelScheduleOpen(false)}
      />

      <Dialog
        open={archiveOpen}
        title="Arsipkan Konten"
        description="Konten yang diarsipkan tidak tampil di website publik dan tidak dapat diubah."
        busy={pending === "archive"}
        onClose={() => setArchiveOpen(false)}
      >
        <form onSubmit={handleArchiveSubmit} noValidate className="space-y-4">
          {archiveError ? <Alert variant="danger">{archiveError}</Alert> : null}
          <div className="space-y-2">
            <Label htmlFor={fid("archive-reason")}>
              Alasan pengarsipan{" "}
              <span aria-hidden="true" className="text-danger">*</span>
            </Label>
            <Textarea
              id={fid("archive-reason")}
              value={archiveReason}
              onChange={(event) => setArchiveReason(event.target.value)}
              maxLength={300}
              rows={3}
              disabled={pending === "archive"}
              required
            />
            <p className="text-xs text-text-muted">
              10–300 karakter.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setArchiveOpen(false)}
              disabled={pending === "archive"}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={pending === "archive"}
            >
              {pending === "archive" ? "Mengarsipkan…" : "Arsipkan"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
