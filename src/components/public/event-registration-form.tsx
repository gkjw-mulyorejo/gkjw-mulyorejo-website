"use client";

import { useState } from "react";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldErrors = Partial<
  Record<"fullName" | "email" | "phone" | "consent", string>
>;

export function EventRegistrationForm({ slug }: { slug: string }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const values = {
      fullName: String(data.get("fullName") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      memberNumber: String(data.get("memberNumber") ?? "").trim(),
      origin: String(data.get("origin") ?? "").trim(),
      notes: String(data.get("notes") ?? "").trim(),
      consent: data.get("consent") === "on",
    };

    const nextErrors: FieldErrors = {};
    if (values.fullName.length < 2) {
      nextErrors.fullName = "Nama lengkap wajib diisi.";
    }
    if (!values.email && !values.phone) {
      nextErrors.email = "Isi email atau nomor telepon.";
    } else if (
      values.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)
    ) {
      nextErrors.email = "Format email tidak valid.";
    }
    if (!values.consent) {
      nextErrors.consent = "Setujui pemrosesan data untuk melanjutkan.";
    }

    setErrors(nextErrors);
    setBanner(null);

    const firstError = Object.keys(nextErrors)[0];
    if (firstError) {
      form.querySelector<HTMLElement>(`[name="${firstError}"]`)?.focus();
      return;
    }

    setSending(true);

    try {
      await apiFetch(`/api/v1/public/events/${encodeURIComponent(slug)}/registrations`, {
        method: "POST",
        body: values,
      });
      setSent(true);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setBanner(error.message);
      } else {
        setBanner("Pendaftaran gagal dikirim. Coba lagi.");
      }
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div
        className="rounded-card border border-success/30 bg-success/5 p-5"
        role="status"
      >
        <p className="font-medium text-text">
          Pendaftaran berhasil dikirim.
        </p>
        <p className="mt-1 text-sm text-text-muted">
          Panitia akan menghubungi Anda bila ada informasi lanjutan.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {banner ? <Alert variant="danger">{banner}</Alert> : null}

      <div className="space-y-1.5">
        <Label htmlFor="reg-fullName">Nama lengkap</Label>
        <Input
          id="reg-fullName"
          name="fullName"
          autoComplete="name"
          maxLength={100}
          required
          aria-invalid={Boolean(errors.fullName)}
        />
        {errors.fullName ? (
          <p role="alert" className="text-xs text-danger">
            {errors.fullName}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="reg-email">Email</Label>
          <Input
            id="reg-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={150}
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email ? (
            <p role="alert" className="text-xs text-danger">
              {errors.email}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reg-phone">Nomor telepon</Label>
          <Input
            id="reg-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength={20}
          />
        </div>
      </div>
      <p className="text-xs text-text-muted">
        Isi minimal salah satu: email atau nomor telepon.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="reg-memberNumber">Nomor anggota (opsional)</Label>
          <Input
            id="reg-memberNumber"
            name="memberNumber"
            maxLength={10}
            placeholder="MBR-000001"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reg-origin">Asal (opsional)</Label>
          <Input id="reg-origin" name="origin" maxLength={100} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reg-notes">Catatan (opsional)</Label>
        <textarea
          id="reg-notes"
          name="notes"
          rows={3}
          maxLength={500}
          className="w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-text focus-visible:border-accent"
        />
      </div>

      <div className="space-y-2">
        <label className="flex items-start gap-2 text-sm leading-6 text-text">
          <input
            type="checkbox"
            name="consent"
            className="mt-1 size-4 rounded border-border accent-[var(--accent)]"
            aria-invalid={Boolean(errors.consent)}
          />
          <span>
            Saya setuju data pendaftaran diproses panitia kegiatan ini.
          </span>
        </label>
        {errors.consent ? (
          <p role="alert" className="text-xs text-danger">
            {errors.consent}
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={sending}>
        {sending ? "Mengirim..." : "Kirim Pendaftaran"}
      </Button>
    </form>
  );
}
