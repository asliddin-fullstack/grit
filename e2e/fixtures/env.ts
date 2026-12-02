/** Shared e2e constants (also read by playwright.config.ts). */
export const E2E_PORT = 8091;
export const E2E_SUPABASE_URL = "http://127.0.0.1:54321";
export const E2E_PUBLISHABLE_KEY = "test-publishable-key";
/** supabase-js default storage key: `sb-${hostname.split(".")[0]}-auth-token`. */
export const AUTH_STORAGE_KEY = `sb-${new URL(E2E_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
export const TEST_UID = "11111111-2222-4333-8444-555555555555";
export const TEST_EMAIL = "hero@example.test";
export const cacheKey = (uid: string = TEST_UID) => `aegis.os.v2.${uid}`;
