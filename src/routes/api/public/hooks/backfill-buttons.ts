// Reprocessa eventos antigos: mensagens de botão salvas como "unknown" e
// limpeza de avatares que na verdade eram foto de grupo.
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

type AnyJson = Record<string, unknown>;

export const Route = createFileRoute("/api/public/hooks/backfill-buttons")({
  server: {
    handlers: {
      GET: async () => new Response("backfill buttons online", { status: 200 }),
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const url = new URL(request.url);
          const fixAvatars = url.searchParams.get("avatars") !== "0";
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { normalizeMessage, extractButtonReply } = await import("@/lib/whatsapp-normalize.server");

          const { data: events } = await supabaseAdmin
            .from("whatsapp_events")
            .select("payload, received_at")
            .order("received_at", { ascending: false })
            .limit(3000);

          let messagesFixed = 0;
          let buttonEvents = 0;

          const { data: unknownRows } = await supabaseAdmin
            .from("whatsapp_messages")
            .select("message_id")
            .eq("message_type", "unknown")
            .limit(2000);
          const unknownIds = new Set(
            ((unknownRows ?? []) as { message_id: string | null }[])
              .map((r) => r.message_id)
              .filter((v): v is string => Boolean(v)),
          );

          for (const e of (events ?? []) as { payload: AnyJson }[]) {
            const p = (e.payload ?? {}) as AnyJson;
            const hasButtons = Boolean(p.buttonsMessage || p.buttonsResponseMessage || p.buttonReply);
            const isUnknown = typeof p.messageId === "string" && unknownIds.has(p.messageId);
            if (!hasButtons && !isUnknown) continue;

            const chatId = (p.phone ?? p.chatId) as string | undefined;
            if (!chatId) continue;
            const norm = normalizeMessage(p, chatId);
            if (!norm) continue;

            const { error } = await supabaseAdmin
              .from("whatsapp_messages")
              .upsert(norm as never, { onConflict: "message_id", ignoreDuplicates: false });
            if (!error) messagesFixed++;

            const reply = extractButtonReply(p);
            if (reply && !norm.from_me) {
              const { error: bErr } = await supabaseAdmin.from("whatsapp_button_events").upsert(
                {
                  group_id: norm.group_id,
                  chat_id: norm.chat_id,
                  phone: (norm.sender_phone ?? "").replace(/\D/g, "") || null,
                  message_id: norm.message_id,
                  source_message_id: reply.sourceMessageId,
                  button_id: reply.buttonId,
                  button_text: reply.buttonText,
                  clicked_at: norm.sent_at,
                } as never,
                { onConflict: "message_id", ignoreDuplicates: true },
              );
              if (!bErr) buttonEvents++;
            }
          }

          // Avatares compartilhados entre telefones diferentes = foto de grupo.
          let avatarsCleared = 0;
          if (fixAvatars) {
            const { data: rows } = await supabaseAdmin
              .from("whatsapp_contact_identity")
              .select("phone, avatar_url")
              .not("avatar_url", "is", null)
              .limit(5000);
            const counts = new Map<string, string[]>();
            for (const r of (rows ?? []) as { phone: string; avatar_url: string }[]) {
              const list = counts.get(r.avatar_url) ?? [];
              list.push(r.phone);
              counts.set(r.avatar_url, list);
            }
            const groupPics = new Set<string>();
            const phonesToClear: string[] = [];
            for (const [avatar, phones] of counts) {
              if (phones.length > 1) {
                groupPics.add(avatar);
                phonesToClear.push(...phones);
              }
            }
            // Também remove avatares idênticos à foto de algum grupo.
            const { data: gpics } = await supabaseAdmin
              .from("whatsapp_groups")
              .select("picture_url")
              .not("picture_url", "is", null);
            const groupUrls = new Set(
              ((gpics ?? []) as { picture_url: string }[]).map((g) => g.picture_url),
            );
            for (const [avatar, phones] of counts) {
              if (groupUrls.has(avatar)) phonesToClear.push(...phones);
            }

            const unique = [...new Set(phonesToClear)];
            if (unique.length > 0) {
              await supabaseAdmin
                .from("whatsapp_contact_identity")
                .update({ avatar_url: null } as never)
                .in("phone", unique);
              await supabaseAdmin
                .from("whatsapp_contact_aliases")
                .update({ avatar_url: null } as never)
                .in("phone", unique);
              avatarsCleared = unique.length;
            }

            const { syncProfilePhotos } = await import("@/lib/contact-autofill.server");
            await syncProfilePhotos({ limit: 300, refresh: true });
          }

          return Response.json({ ok: true, messagesFixed, buttonEvents, avatarsCleared });
        } catch (e) {
          return Response.json(
            { ok: false, error: e instanceof Error ? e.message : String(e) },
            { status: 500 },
          );
        }
      },
    },
  },
});
