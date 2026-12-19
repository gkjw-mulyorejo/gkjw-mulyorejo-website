"use client";

import { useEffect, useRef, useState } from "react";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldErrors = Partial<Record<"name" | "email" | "subject" | "message" | "consent", string>>;

export function ContactForm() {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [messageLength, setMessageLength] = useState(0);
  const idempotencyKey = useRef("");

  useEffect(() => {
    idempotencyKey.current = crypto.randomUUID();
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const values = {
      name: String(data.get("name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      subject: String(data.get("subject") ?? "").trim(),
      message: String(data.get("message") ?? "").trim(),
      consent: data.get("consent") === "on",
      website: String(data.get("website") ?? ""),
    };

    const nextErrors: FieldErrors = {};
    if (values.name.length < 2 || values.name.length > 100) {
      nextErrors.name = "Nama wajib diisi (2–100 karakter).";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
      nextErrors.email = "Email tidak valid.";
    }
    if (values.subject.length < 5 || values.subject.length > 150) {
      nextErrors.subject = "Subjek wajib diisi (5–150 karakter).";
    }
    if (values.message.length < 20 || values.message.length > 2000) {
      nextErrors.message =
        values.message.length > 2000
          ? "Pesan maksimal 2.000 karakter."
          : "Pesan wajib diisi (20–2.000 karakter).";
    }
    if (!values.consent) {
      nextErrors.consent = "Persetujuan pemrosesan data wajib dicentang.";
    }

    setErrors(nextErrors);
    setBanner(null);

    const firstError = Object.keys(nextErrors)[0];
    if (firstError) {
      const element = form.querySelector<HTMLElement>(`[name="${firstError}"]`);
      element?.focus();
      return;
    }

    setSending(true);

    try {
      if (!idempotencyKey.current) {
        idempotencyKey.current = crypto.randomUUID();
      }

      await apiFetch("/api/v1/public/contact", {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKey.current,
        },
        body: values,
      });
      setSent(true);
      setMessageLength(0);
      idempotencyKey.current = crypto.randomUUID();
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 429) {
        setBanner("Terlalu banyak pengiriman. Coba lagi beberapa menit lagi.");
      } else if (error instanceof ApiClientError && error.status === 503) {
        setBanner("Layanan sedang tidak tersedia. Coba lagi nanti.");
      } else {
        setBanner("Pesan gagal dikirim. Coba lagi.");
      }
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-card border border-success/30 bg-success/5 p-6" role="status">
        <h2 className="text-lg font-semibold text-text">
          Pesan Anda sudah kami terima
        </h2>
        <p className="mt-2 text-sm leading-6 text-text-muted">
          Kami akan membalas melalui email yang Anda cantumkan.
        </p>
        <Button
          type="button"
          variant="secondary"
          className="mt-5"
          onClick={() => setSent(false)}
        >
          Kirim pesan lain
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-5 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      {banner ? <Alert variant="danger">{banner}</Alert> : null}

      <div className="space-y-1.5">
        <Label htmlFor="contact-name">Nama</Label>
        <Input
          id="contact-name"
          name="name"
          autoComplete="name"
          maxLength={100}
          required
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "contact-name-error" : undefined}
        />
        {errors.name ? (
          <p id="contact-name-error" role="alert" className="text-xs text-danger">
            {errors.name}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="contact-email">Email</Label>
        <Input
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={120}
          required
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "contact-email-error" : undefined}
        />
        {errors.email ? (
          <p id="contact-email-error" role="alert" className="text-xs text-danger">
            {errors.email}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="contact-subject">Subjek</Label>
        <Input
          id="contact-subject"
          name="subject"
          maxLength={150}
          required
          aria-invalid={Boolean(errors.subject)}
          aria-describedby={errors.subject ? "contact-subject-error" : undefined}
        />
        {errors.subject ? (
          <p id="contact-subject-error" role="alert" className="text-xs text-danger">
            {errors.subject}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="contact-message">Pesan</Label>
          <span className="text-xs text-text-muted" aria-live="polite">
            {messageLength}/2000
          </span>
        </div>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          maxLength={2000}
          required
          onChange={(event) => setMessageLength(event.currentTarget.value.length)}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? "contact-message-error" : undefined}
          className="w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted/80 focus-visible:border-accent aria-[invalid=true]:border-danger"
        />
        {errors.message ? (
          <p id="contact-message-error" role="alert" className="text-xs text-danger">
            {errors.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <label className="flex items-start gap-2 text-sm leading-6 text-text">
          <input
            type="checkbox"
            name="consent"
            className="mt-1 size-4 rounded border-border accent-[var(--accent)]"
            aria-invalid={Boolean(errors.consent)}
            aria-describedby={errors.consent ? "contact-consent-error" : undefined}
          />
          <span>
            Saya setuju data yang dikirim diproses untuk keperluan balasan
            sekretariat jemaat.
          </span>
        </label>
        {errors.consent ? (
          <p id="contact-consent-error" role="alert" className="text-xs text-danger">
            {errors.consent}
          </p>
        ) : null}
      </div>

      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input
          id="contact-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
        />
      </div>

      <Button type="submit" disabled={sending} className="w-full sm:w-auto">
        {sending ? "Mengirim..." : "Kirim Pesan"}
      </Button>
    </form>
  );
}
