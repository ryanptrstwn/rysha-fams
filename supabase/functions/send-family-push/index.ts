import { activeFamilyTokens, sendFamilyMessage } from "../_shared/fcm.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const expected = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!expected || req.headers.get("x-push-webhook-secret") !== expected) return new Response("Unauthorized", { status: 401 });
  try {
    const event = await req.json();
    const row = event.record;
    if (!row || row.collection !== "transactions" || row.deleted) return Response.json({ ignored: true });
    const familyId = String(row.family_id || "");
    if (!familyId) return new Response("Missing family", { status: 400 });
    const actor = row.updated_by ? String(row.updated_by) : undefined;
    const tokens = await activeFamilyTokens(familyId, actor);
    const action = String(event.type || "INSERT").toUpperCase() === "INSERT" ? "Transaksi keluarga baru" : "Transaksi keluarga diperbarui";
    // Deliberately omit amount and description from Android lock-screen text.
    return Response.json(await sendFamilyMessage(tokens, "Rysha Fams", action + ". Ketuk untuk melihat ringkasan.", `transaction-${row.record_id}`));
  } catch (error) {
    console.error("Push event failed", error);
    return new Response("Push event failed", { status: 500 });
  }
});
