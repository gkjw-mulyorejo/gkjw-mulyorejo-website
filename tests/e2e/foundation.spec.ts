import "dotenv/config";
import { expect, test } from "@playwright/test";

test("halaman publik menampilkan identitas jemaat", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Bersekutu, Melayani, Bersaksi." }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Masuk ke CMS" })).toBeVisible();
});

test("halaman login menampilkan form masuk", async ({ page }) => {
  await page.goto("/login");

  await expect(
    page.getByRole("heading", { name: "Masuk ke CMS" }),
  ).toBeVisible();
  await expect(page.getByLabel(/Username atau email/)).toBeVisible();
  await expect(page.getByLabel(/Password/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Masuk" })).toBeVisible();
});

test("halaman CMS mengarahkan pengunjung tanpa sesi ke login", async ({
  page,
}) => {
  await page.goto("/cms/dashboard");
  await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
  await expect(
    page.getByRole("heading", { name: "Masuk ke CMS" }),
  ).toBeVisible();

  await page.goto("/cms/profile/security");
  await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });

  await page.goto("/cms/content");
  await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
});

const seedUsername = process.env.SEED_SUPER_ADMIN_USERNAME;
const seedPassword = process.env.SEED_SUPER_ADMIN_PASSWORD;

test("Super Admin development dapat masuk ke CMS lalu keluar", async ({
  page,
}) => {
  test.setTimeout(60_000);
  test.skip(
    !seedUsername || !seedPassword,
    "Kredensial seed development tidak tersedia.",
  );

  await page.goto("/login");
  await page.getByLabel(/Username atau email/).fill(seedUsername!);
  await page.getByLabel(/Password/).fill(seedPassword!);
  await page.getByRole("button", { name: "Masuk" }).click();

  await expect(page).toHaveURL(/\/cms\/dashboard$/, { timeout: 20_000 });
  await expect(
    page.getByRole("heading", { name: "Dashboard" }),
  ).toBeVisible();
  await expect(page.getByText(`@${seedUsername!.toLowerCase()}`)).toBeVisible();

  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/login$/, { timeout: 20_000 });
  await expect(
    page.getByRole("heading", { name: "Masuk ke CMS" }),
  ).toBeVisible();
});
