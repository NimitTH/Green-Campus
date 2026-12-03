import { expect, test, type Page } from "@playwright/test";

// Sign in with Google (docs/superpowers/specs/2026-11-26-google-signin-design.md). Runs with NEXT_PUBLIC_GOOGLE_AUTH=on
// (playwright.config.ts). Real Google is never reached: the Supabase authorize request is intercepted.

async function captureAuthorize(page: Page): Promise<() => URL | null> {
  let captured: URL | null = null;
  await page.route("**/auth/v1/authorize**", async (route) => {
    captured = new URL(route.request().url());
    await route.fulfill({ status: 200, contentType: "text/html", body: "<p>stub google</p>" });
  });
  return () => captured;
}

test("Google button goes to the Supabase Google authorize URL and keeps next", async ({ page, context }) => {
  const authorize = await captureAuthorize(page);
  await page.goto("/login?next=%2Frewards");
  await page.getByRole("button", { name: "เข้าสู่ระบบด้วย Google" }).filter({ visible: true }).click();
  await expect.poll(() => authorize()?.searchParams.get("provider") ?? null).toBe("google");
  expect(authorize()!.searchParams.get("redirect_to")).toMatch(/\/auth\/callback\/google$/);
  const cookie = (await context.cookies()).find((c) => c.name === "gc_oauth_next");
  expect(cookie && decodeURIComponent(cookie.value)).toBe("/rewards");
});

test("register page has the working Google button too", async ({ page }) => {
  const authorize = await captureAuthorize(page);
  await page.goto("/register");
  await page.getByRole("button", { name: "สมัครสมาชิกด้วย Google" }).filter({ visible: true }).click();
  await expect.poll(() => authorize()?.searchParams.get("provider") ?? null).toBe("google");
});

// Final review M4: while the browser leaves for Google the button keeps keyboard focus and the status says why.
test("while leaving for Google the button keeps focus and announces it", async ({ page }) => {
  // The page leaves for Google right away and Playwright waits on a pending navigation, so the page reports its own
  // state the moment the pending message appears.
  const seen: Array<{ focused: boolean; ariaDisabled: string | null }> = [];
  await page.exposeFunction("reportGooglePending", (s: { focused: boolean; ariaDisabled: string | null }) => seen.push(s));
  await captureAuthorize(page);
  await page.goto("/login");
  await page.evaluate(() => {
    const report = (window as unknown as { reportGooglePending: (s: unknown) => void }).reportGooglePending;
    new MutationObserver(() => {
      const announced = [...document.querySelectorAll('[role="status"]')].some((el) => el.textContent?.includes("กำลังไปหน้า Google..."));
      if (!announced) return;
      const active = document.activeElement;
      report({ focused: active?.textContent?.includes("เข้าสู่ระบบด้วย Google") ?? false, ariaDisabled: active?.getAttribute("aria-disabled") ?? null });
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  const button = page.getByRole("button", { name: "เข้าสู่ระบบด้วย Google" }).filter({ visible: true });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => seen[0] ?? null).toEqual({ focused: true, ariaDisabled: "true" });
});

test("cancel at Google lands on the login page with the Google message", async ({ page }) => {
  await page.goto("/auth/callback/google?error=access_denied&error_description=cancelled");
  await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("error") === "google");
  await expect(page.getByText("เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองอีกครั้ง").filter({ visible: true })).toBeVisible();
});

test("a bad code also lands on the login page with the Google message", async ({ page }) => {
  await page.goto("/auth/callback/google?code=not-a-real-code");
  await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("error") === "google");
});

// Final review I1: a suspended student is banned in Auth, so Supabase refuses the Google sign-in itself and returns
// error_code=user_banned; the page must say the account is suspended, not "try again".
test("a banned (suspended) account returning from Google sees the suspended message", async ({ page }) => {
  await page.goto("/auth/callback/google?error=access_denied&error_code=user_banned&error_description=User+is+banned");
  await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("error") === "suspended");
  await expect(page.getByText("บัญชีนี้ถูกระงับ ติดต่อครูหรือผู้ดูแล").filter({ visible: true })).toBeVisible();
});
