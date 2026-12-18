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

  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Masuk ke CMS" }),
  ).toBeVisible();
});
