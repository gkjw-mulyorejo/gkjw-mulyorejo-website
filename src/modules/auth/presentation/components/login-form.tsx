"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldErrors = {
  identifier?: string;
  password?: string;
};

type LoginResponse = {
  user: unknown;
  expiresAt: string;
};

export function LoginForm() {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  useEffect(() => {
    const timer = window.setTimeout(() => setHydrated(true), 0);

    return () => window.clearTimeout(timer);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    const formData = new FormData(event.currentTarget);
    const identifier = String(formData.get("identifier") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const errors: FieldErrors = {};

    if (!identifier) {
      errors.identifier = "Username atau email wajib diisi.";
    } else if (identifier.length > 254) {
      errors.identifier =
        "Username atau email maksimal 254 karakter.";
    }

    if (!password) {
      errors.password = "Password wajib diisi.";
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setFormError(null);
      return;
    }

    setPending(true);
    setFormError(null);

    try {
      await apiFetch<LoginResponse>("/api/v1/auth/login", {
        method: "POST",
        body: { identifier, password },
      });
      router.replace("/cms/dashboard");
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        setFormError(caught.message);

        if (caught.code === "INVALID_CREDENTIALS") {
          passwordRef.current?.focus();
        }
      } else {
        setFormError("Terjadi kesalahan saat masuk. Coba lagi.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      method="post"
      noValidate
      className="space-y-6 rounded-card border border-border bg-surface p-6 shadow-card sm:p-8"
    >
      {formError ? <Alert variant="danger">{formError}</Alert> : null}

      <div className="space-y-2">
        <Label htmlFor="login-identifier">
          Username atau email{" "}
          <span aria-hidden="true" className="text-danger">
            *
          </span>
        </Label>
        <Input
          id="login-identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          placeholder="budi-santoso"
          autoFocus
          disabled={pending}
          required
          aria-invalid={fieldErrors.identifier ? true : undefined}
          aria-describedby={
            fieldErrors.identifier ? "login-identifier-error" : undefined
          }
        />
        {fieldErrors.identifier ? (
          <p id="login-identifier-error" className="text-sm text-danger">
            {fieldErrors.identifier}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="login-password">
          Password{" "}
          <span aria-hidden="true" className="text-danger">
            *
          </span>
        </Label>
        <div className="relative">
          <Input
            ref={passwordRef}
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            disabled={pending}
            required
            className="pr-11"
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby={
              fieldErrors.password ? "login-password-error" : undefined
            }
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setShowPassword((visible) => !visible)}
            disabled={pending}
            aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
            aria-pressed={showPassword}
            className="absolute right-1 top-1/2 size-8 -translate-y-1/2"
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
          </Button>
        </div>
        {fieldErrors.password ? (
          <p id="login-password-error" className="text-sm text-danger">
            {fieldErrors.password}
          </p>
        ) : null}
      </div>

      <Button
        type="submit"
        className="w-full"
        disabled={pending || !hydrated}
      >
        {pending ? "Memproses…" : "Masuk"}
      </Button>

      <p className="text-center text-xs leading-5 text-text-muted">
        Akun dibuat oleh Admin Gereja. Hubungi Admin Gereja bila belum memiliki
        akun.
      </p>
    </form>
  );
}
