import crypto from "crypto";

type ShareKind = "development" | "property" | "unit";

type SharePayload = {
  kind: ShareKind;
  id: string;
  v: 1;
};

function getSecret() {
  return (
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.SUPABASE_JWT_SECRET ||
    "barrera-brokers-local-share-secret"
  );
}

function sign(value: string) {
  return crypto
    .createHmac("sha256", getSecret())
    .update(value)
    .digest("base64url");
}

export function createShareToken(kind: ShareKind, id: string) {
  const payload = Buffer.from(
    JSON.stringify({ kind, id, v: 1 } satisfies SharePayload)
  ).toString("base64url");

  return `${payload}.${sign(payload)}`;
}

export function hasValidShareToken(
  token: string | null | undefined,
  kind: ShareKind,
  id: string
) {
  if (!token) return false;

  const segments = token.split(".");
  if (segments.length !== 2) return false;
  const [payload, signature] = segments;
  if (!payload || !signature) return false;

  const expected = sign(payload);
  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (signatureBuffer.length !== expectedBuffer.length) return false;
  if (!crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as SharePayload;
    return parsed.v === 1 && parsed.kind === kind && parsed.id === id;
  } catch {
    return false;
  }
}

export function withShareParam(path: string, token?: string) {
  if (!token) return path;
  const hashIndex = path.indexOf("#");
  const base = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}share=${encodeURIComponent(token)}${hash}`;
}

// A new cover produces a new URL so messaging apps can refresh cached cards.
export function withListingPreviewParam(path: string, cover?: string) {
  const revision = crypto.createHash("sha256").update(`cover-v3:${cover || ""}`).digest("hex").slice(0, 12);
  const hashIndex = path.indexOf("#");
  const base = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  return `${base}${base.includes("?") ? "&" : "?"}preview=${revision}${hash}`;
}

// Separate purpose from listing previews. Never sign prices with a local fallback.
export function pricePass(kind: "unit" | "property", id: string, staff: boolean, received?: string) {
  if (!(process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || process.env.SUPABASE_JWT_SECRET)) return;
  const token = sign(JSON.stringify(["listing-price-v1", kind, id]));
  if (staff || token === received) return token;
}
