import { SignJWT, importPKCS8 } from "npm:jose@5.9.6";

const serviceUrl = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const serviceAccount = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT_JSON") || "{}");

async function accessToken() {
  if (!serviceAccount.client_email || !serviceAccount.private_key || !serviceAccount.project_id) {
    throw new Error("FCM service account is not configured");
  }
  const key = await importPKCS8(serviceAccount.private_key, "RS256");
  const jwt = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(serviceAccount.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Firebase authorization failed");
  return data.access_token as string;
}

async function rest(path: string, init: RequestInit = {}) {
  const response = await fetch(`${serviceUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Supabase REST error ${response.status}`);
  return text ? JSON.parse(text) : null;
}

export async function activeFamilyTokens(familyId: string, excludeUserId?: string) {
  const members = await rest(`ruma_family_members?family_id=eq.${encodeURIComponent(familyId)}&select=user_id`);
  const ids = members.map((m: { user_id: string }) => m.user_id).filter((id: string) => id !== excludeUserId);
  if (!ids.length) return [] as string[];
  const rows = await rest(`ruma_push_devices?family_id=eq.${encodeURIComponent(familyId)}&user_id=in.(${ids.join(",")})&select=fcm_token`);
  return [...new Set(rows.map((r: { fcm_token: string }) => r.fcm_token))] as string[];
}

export async function sendFamilyMessage(tokens: string[], title: string, body: string, tag: string) {
  if (!tokens.length) return { sent: 0 };
  const bearer = await accessToken();
  const results = await Promise.all(tokens.map(async (token) => {
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
      body: JSON.stringify({ message: { token, data: { title, body, tag, url: "./index.html" }, webpush: { headers: { TTL: "86400", Urgency: "high" } } } }),
    });
    if (!response.ok) console.warn("FCM send failed", response.status);
    return response.ok;
  }));
  return { sent: results.filter(Boolean).length };
}

export async function adminRest(path: string, init: RequestInit = {}) { return await rest(path, init); }
