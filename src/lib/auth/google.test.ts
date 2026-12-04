import { describe, expect, it } from "vitest";
import { GOOGLE_CALLBACK_PATH, OAUTH_NEXT_COOKIE, OAUTH_NEXT_MAX_AGE, googleCallbackTarget, isBanError, isGoogleAuthEnabled, usesGoogleSignIn } from "./google";
import { GOOGLE_FAILED_MESSAGE, GOOGLE_PENDING_MESSAGE, loginErrorMessage } from "./messages";

describe("googleCallbackTarget", () => {
  it("a failed or missing exchange goes to the login page with the Google message", () => {
    expect(googleCallbackTarget({ exchanged: false, suspended: false, next: "/rewards" })).toBe("/login?error=google");
  });
  it("a suspended account goes to the login page with the suspended message", () => {
    expect(googleCallbackTarget({ exchanged: true, suspended: true, next: "/rewards" })).toBe("/login?error=suspended");
  });
  it("otherwise the safe next path, /dashboard by default", () => {
    expect(googleCallbackTarget({ exchanged: true, suspended: false, next: "/rewards?q=1" })).toBe("/rewards?q=1");
    for (const next of ["//evil.com", "https://evil.com", undefined, ""]) {
      expect(googleCallbackTarget({ exchanged: true, suspended: false, next })).toBe("/dashboard");
    }
  });
});

describe("isGoogleAuthEnabled", () => {
  it("is on only for the exact value on", () => {
    expect(isGoogleAuthEnabled("on")).toBe(true);
    for (const v of ["1", "true", "", " on", undefined]) expect(isGoogleAuthEnabled(v)).toBe(false);
  });
});

describe("constants", () => {
  it("match the design", () => {
    expect(OAUTH_NEXT_COOKIE).toBe("gc_oauth_next");
    expect(OAUTH_NEXT_MAX_AGE).toBe(600);
    expect(GOOGLE_CALLBACK_PATH).toBe("/auth/callback/google");
  });
});

describe("loginErrorMessage google", () => {
  it("has its own message, not the e-mail link one", () => {
    expect(GOOGLE_FAILED_MESSAGE).toBe("เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองอีกครั้ง");
    expect(loginErrorMessage("google")).toBe(GOOGLE_FAILED_MESSAGE);
  });
  it("has a pending message for the button (M4)", () => {
    expect(GOOGLE_PENDING_MESSAGE).toBe("กำลังไปหน้า Google...");
  });
});

describe("usesGoogleSignIn (minor M6)", () => {
  it("is true when the Auth providers include google", () => {
    expect(usesGoogleSignIn({ providers: ["google"] })).toBe(true);
    expect(usesGoogleSignIn({ provider: "email", providers: ["email", "google"] })).toBe(true);
  });
  it("is false for password-only or unknown metadata", () => {
    for (const meta of [{ providers: ["email"] }, { provider: "google" }, { providers: "google" }, {}, null, undefined]) {
      expect(usesGoogleSignIn(meta)).toBe(false);
    }
  });
});

describe("banned users (final review I1)", () => {
  it("a ban reported before the exchange still shows the suspended message", () => {
    expect(googleCallbackTarget({ exchanged: false, suspended: true, next: "/rewards" })).toBe("/login?error=suspended");
  });
  it("recognises the Supabase ban code from the callback query or the exchange error", () => {
    expect(isBanError("user_banned")).toBe(true);
    for (const code of [null, undefined, "", "access_denied", "bad_code_verifier"]) expect(isBanError(code)).toBe(false);
  });
});
