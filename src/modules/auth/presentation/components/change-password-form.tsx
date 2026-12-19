"use client";

import { useRef, useState, type FormEvent } from "react";
import { Check, Circle } from "lucide-react";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  evaluatePasswordRules,
  isPasswordValid,
  type PasswordRuleState,
} from "../password-rules";

type FieldErrors = {
  currentPassword?: string;
  password?: string;
};

const RULE_LABELS: Array<{ key: keyof PasswordRuleState; label: string }> = [
  { key: "minLength", label: "Minimal 12 karakter" },
  { key: "hasLetter", label: "Mengandung huruf" },
  { key: "hasNumber", label: "Mengandung angka" },
  { key: "matches", label: "Konfirmasi password sama" },
];

export function ChangePasswordForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const rules = evaluatePasswordRules(password, confirmation);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    const errors: FieldErrors = {};

    if (!currentPassword) {
      errors.currentPassword = "Password saat ini wajib diisi.";
    }

    if (!isPasswordValid(rules)) {
      errors.password = "Password baru belum memenuhi semua syarat.";
    }

    setFieldErrors(errors);
    setSuccess(null);

    if (Object.keys(errors).length > 0) {
      setFormError(null);
      return;
    }

    setPending(true);
    setFormError(null);

    try {
      await apiFetch<{ message: string }>("/api/v1/auth/change-password", {
        method: "POST",
        body: {
          currentPassword,
          password,
          passwordConfirmation: confirmation,
        },
      });
      setSuccess("Password diperbarui. Perangkat lain telah dikeluarkan.");
      setCurrentPassword("");
      setPassword("");
      setConfirmation("");
      formRef.current?.reset();
    } catch (caught) {
      if (caught instanceof ApiClientError) {
        if (caught.code === "CURRENT_PASSWORD_INVALID") {
          setFieldErrors({ currentPassword: caught.message });
        } else {
          setFormError(caught.message);
        }
      } else {
        setFormError("Terjadi kesalahan saat menyimpan. Coba lagi.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      method="post"
      noValidate
      className="max-w-[640px] space-y-6 rounded-card border border-border bg-surface p-6 shadow-card"
    >
      {success ? <Alert variant="success">{success}</Alert> : null}
      {formError ? <Alert variant="danger">{formError}</Alert> : null}

      <div className="space-y-2">
        <Label htmlFor="current-password">
          Password saat ini{" "}
          <span aria-hidden="true" className="text-danger">
            *
          </span>
        </Label>
        <Input
          id="current-password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          disabled={pending}
          required
          aria-invalid={fieldErrors.currentPassword ? true : undefined}
          aria-describedby={
            fieldErrors.currentPassword ? "current-password-error" : undefined
          }
        />
        {fieldErrors.currentPassword ? (
          <p id="current-password-error" className="text-sm text-danger">
            {fieldErrors.currentPassword}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="new-password">
          Password baru{" "}
          <span aria-hidden="true" className="text-danger">
            *
          </span>
        </Label>
        <Input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={pending}
          required
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={
            fieldErrors.password ? "new-password-error" : "password-rules"
          }
        />
        {fieldErrors.password ? (
          <p id="new-password-error" className="text-sm text-danger">
            {fieldErrors.password}
          </p>
        ) : null}
        <ul id="password-rules" className="grid gap-1 pt-1 text-sm sm:grid-cols-2">
          {RULE_LABELS.map((rule) => {
            const met = rules[rule.key];

            return (
              <li
                key={rule.key}
                className={cn(
                  "flex items-center gap-2",
                  met ? "text-success" : "text-text-muted",
                )}
              >
                {met ? (
                  <Check aria-hidden="true" className="size-4 shrink-0" />
                ) : (
                  <Circle aria-hidden="true" className="size-4 shrink-0" />
                )}
                <span>
                  {rule.label}
                  <span className="sr-only">
                    {met ? ": terpenuhi" : ": belum terpenuhi"}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirm-password">
          Konfirmasi password baru{" "}
          <span aria-hidden="true" className="text-danger">
            *
          </span>
        </Label>
        <Input
          id="confirm-password"
          name="passwordConfirmation"
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          disabled={pending}
          required
          aria-invalid={confirmation && !rules.matches ? true : undefined}
          aria-describedby={
            confirmation && !rules.matches ? "confirm-password-error" : undefined
          }
        />
        {confirmation && !rules.matches ? (
          <p id="confirm-password-error" className="text-sm text-danger">
            Konfirmasi password tidak sama.
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Menyimpan…" : "Simpan password"}
      </Button>
    </form>
  );
}
