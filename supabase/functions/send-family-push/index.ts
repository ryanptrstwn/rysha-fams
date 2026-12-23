import { activeFamilyTokens, familyMemberDisplayName, sendFamilyMessage } from "../_shared/fcm.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const expected = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!expected || req.headers.get("x-push-webhook-secret") !== expected) return new Response("Unauthorized", { status: 401 });
  try {
    const event = await req.json();
    const row = event.record;
    if (!row || row.collection !== "transactions") return Response.json({ ignored: true });
    const familyId = String(row.family_id || "");
    if (!familyId) return new Response("Missing family", { status: 400 });
    const actor = row.updated_by ? String(row.updated_by) : undefined;
    const tokens = await activeFamilyTokens(familyId, actor);
    const eventType = String(event.type || "INSERT").toUpperCase();
    const action = eventType === "INSERT" ? "menambahkan" : row.deleted ? "menghapus" : "mengedit";
    const actorName = await familyMemberDisplayName(familyId, actor);
    // Show the actor and action while keeping transaction details private on the lock screen.
    const result = await sendFamilyMessage(tokens, "Aktivitas transaksi keluarga", `${actorName} ${action} transaksi.`, `transaction-${row.record_id}-${row.revision || row.updated_at || Date.now()}`, "./index.html?page=transactions");
    console.log("Transaction push delivery", JSON.stringify({ deviceCount: tokens.length, sent: result.sent, invalid: result.invalid || 0 }));
    return Response.json(result);
  } catch (error) {
    console.error("Push event failed", error);
    return new Response("Push event failed", { status: 500 });
  }
});
