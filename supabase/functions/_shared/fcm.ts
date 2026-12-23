import { SignJWT, importPKCS8 } from "npm:jose@5.9.6";

const serviceUrl = Deno.env.get("SUPABASE_URL")!;
function getServiceKey() {
  const keyMap = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (keyMap) {
    try {
      const parsed = JSON.parse(keyMap);
      const key = parsed.default || Object.values(parsed)[0];
      if (typeof key === "string" && key) return key;
    } catch (_) {
      // Fall through to the legacy environment variables.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY") || "";
}
const serviceKey = getServiceKey();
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
  if (!serviceKey) throw new Error("Supabase secret API key is not configured for this Edge Function");
  const keyHeaders = serviceKey.startsWith("sb_secret_")
    ? { apikey: serviceKey }
    : { apikey: serviceKey, authorization: `Bearer ${serviceKey}` };
  const response = await fetch(`${serviceUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      ...keyHeaders,
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await response.text();
  if (!response.ok) {
    const code = response.headers.get("sb-error-code");
    const details = text.slice(0, 300);
    throw new Error(`Supabase REST error ${response.status}${code ? ` (${code})` : ""}${details ? `: ${details}` : ""}`);
  }
  return text ? JSON.parse(text) : null;
}

export async function activeFamilyTokens(familyId: string, excludeUserId?: string) {
  const members = await rest(`ruma_family_members?family_id=eq.${encodeURIComponent(familyId)}&select=user_id`);
  const ids = members.map((m: { user_id: string }) => m.user_id).filter((id: string) => id !== excludeUserId);
  if (!ids.length) return [] as string[];
  const rows = await rest(`ruma_push_devices?family_id=eq.${encodeURIComponent(familyId)}&user_id=in.(${ids.join(",")})&select=fcm_token`);
  return [...new Set(rows.map((r: { fcm_token: string }) => r.fcm_token))] as string[];
}

export async function familyMemberDisplayName(familyId: string, userId?: string) {
  if (!userId) return "Anggota keluarga";
  const rows = await rest(`ruma_family_members?family_id=eq.${encodeURIComponent(familyId)}&user_id=eq.${encodeURIComponent(userId)}&select=display_name&limit=1`);
  return String(rows[0]?.display_name || "Anggota keluarga");
}

export async function sendFamilyMessage(tokens: string[], title: string, body: string, tag: string, url = "./index.html") {
  if (!tokens.length) return { sent: 0 };
  const bearer = await accessToken();
  const results = await Promise.all(tokens.map(async (token) => {
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
      body: JSON.stringify({ message: { token, data: { title, body, tag, url }, webpush: { headers: { TTL: "86400", Urgency: "high" } } } }),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 400);
      console.warn("FCM send failed", response.status, detail);
      let unregistered = response.status === 404;
      try {
        const parsed = JSON.parse(detail);
        unregistered ||= parsed?.error?.details?.some((item: { errorCode?: string }) => item.errorCode === "UNREGISTERED") === true;
      } catch (_) {
        // A 404 response is enough to treat this FCM registration as stale.
      }
      if (unregistered) {
        try {
          await rest(`ruma_push_devices?fcm_token=eq.${encodeURIComponent(token)}`, { method: "DELETE" });
          console.log("Removed an unregistered FCM token from Supabase.");
        } catch (error) {
          console.warn("Could not remove unregistered FCM token:", error instanceof Error ? error.message : String(error));
        }
      }
    }
    return response.ok;
  }));
  return { sent: results.filter(Boolean).length, invalid: results.filter((ok) => !ok).length };
}

export async function adminRest(path: string, init: RequestInit = {}) { return await rest(path, init); }
