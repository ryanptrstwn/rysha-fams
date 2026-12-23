import { activeFamilyTokens, adminRest, sendFamilyMessage } from "../_shared/fcm.ts";

function jakartaDatePlus(days: number) {
  const now = new Date(Date.now() + days * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const expected = Deno.env.get("PUSH_CRON_SECRET");
  if (!expected || req.headers.get("x-push-cron-secret") !== expected) return new Response("Unauthorized", { status: 401 });
  try {
    const tomorrow = jakartaDatePlus(1);
    const rows = await adminRest("ruma_family_records?collection=eq.recurring&deleted=eq.false&select=family_id,record_id,payload");
    let sent = 0;
    for (const row of rows) {
      const item = row.payload || {};
      if (item.nextDue !== tomorrow) continue;
      const existing = await adminRest(`ruma_push_reminder_log?family_id=eq.${encodeURIComponent(row.family_id)}&record_id=eq.${encodeURIComponent(row.record_id)}&due_date=eq.${tomorrow}&select=record_id`);
      if (existing.length) continue;
      const tokens = await activeFamilyTokens(String(row.family_id));
      if (!tokens.length) continue;
      const result = await sendFamilyMessage(tokens, "Pengingat Rysha Fams", `Jadwal ${item.type === "income" ? "pemasukan" : "tagihan"} keluarga jatuh tempo besok.`, `reminder-${row.record_id}-${tomorrow}`, "./index.html?page=recurring");
      if (result.sent) {
        await adminRest("ruma_push_reminder_log?on_conflict=family_id,record_id,due_date", {
          method: "POST",
          headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({ family_id: row.family_id, record_id: row.record_id, due_date: tomorrow }),
        });
        sent += result.sent;
      }
    }
    return Response.json({ sent, dueDate: tomorrow });
  } catch (error) {
    console.error("Due reminder failed", error);
    return new Response("Due reminder failed", { status: 500 });
  }
});
