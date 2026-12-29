import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { cert, deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { expect, it } from "vitest";

it("passkey sign-in only uses claims Firebase accepts", async () => {
  const src = readFileSync("src/app/api/v1/passkeys/login/verify/route.ts", "utf8");
  const claims = [...(/createCustomToken\(rec\.uid, \{([^}]*)\}/.exec(src)?.[1] ?? "").matchAll(/(\w+):/g)].map((m) => m[1]);
  expect(claims.length).toBeGreaterThan(0);
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  const app = initializeApp({ credential: cert({ projectId: "test", clientEmail: "a@test.iam.gserviceaccount.com", privateKey }) }, "claims-test");
  await expect(getAuth(app).createCustomToken("u", Object.fromEntries(claims.map((c) => [c, "x"])))).resolves.toBeTruthy();
  await deleteApp(app);
});
