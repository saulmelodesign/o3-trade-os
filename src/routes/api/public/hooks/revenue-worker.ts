// Worker do Azify Revenue (cron a cada minuto): jobs, fila de envio, playbook diário e sincronização do HubSpot.
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/hooks/revenue-worker")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const fail = await authenticateCronRequest(request);
        if (fail) return fail;
        const { processJobs, processOutbox, scheduleDailyPlaybooks, sweepPendingAiReplies } =
          await import("@/lib/revenue.server");
        // tarefas de agenda não precisam rodar todo minuto: playbook e resumo semanal a cada 10 min
        if (new Date().getUTCMinutes() % 10 === 0) await scheduleDailyPlaybooks();
        await sweepPendingAiReplies();
        const jobs = await processJobs(30);
        const outbox = await processOutbox(30);
        const { processEmailQueue } = await import("@/lib/email.server");
        const emails = await processEmailQueue(30);
        await (await import("@/lib/email.server")).promoteScheduledCampaigns();
        // HubSpot → Azify OS em fatias de até 30s (trava própria evita duas execuções juntas)
        let hubspot: { tenants: number } | { error: string } = { tenants: 0 };
        try {
          hubspot = await (await import("@/lib/hubspot-sync.server")).runHubspotSyncTick(30_000);
        } catch (e) {
          hubspot = { error: (e as Error).message };
        }
        return Response.json({
          ok: true,
          jobs: jobs.length,
          outbox: outbox.length,
          emails: emails.length,
          hubspot,
        });
      },
    },
  },
});
