import { execSync } from "node:child_process";

/**
 * Point the suite at a dedicated database and bring its schema up to date.
 *
 * A separate database, never the development one: these tests truncate tables
 * between cases, and pointing them at a database with real work in it would
 * destroy it. The URL must therefore be explicit; there is no default that
 * could accidentally be the wrong one.
 */
export async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set. Integration tests refuse to guess which " +
        "database to truncate. Example: postgresql://basow:basow@127.0.0.1:15432/ba_sow_maker_test?schema=public"
    );
  }
  if (/\/ba_sow_maker(\?|$)/.test(url)) {
    throw new Error("TEST_DATABASE_URL points at the development database.");
  }

  process.env.DATABASE_URL = url;
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
