// Worker do Azify Revenue (cron a cada minuto): jobs, fila de envio e playbook diário.
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/hooks/revenue-worker")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const fail = await authenticateCronRequest(request);
        if (fail) return fail;
        const { processJobs, processOutbox, scheduleDailyPlaybooks, sweepPendingAiReplies } = await import("@/lib/revenue.server");
        // tarefas de agenda não precisam rodar todo minuto: playbook e resumo a cada 10 min, SLA a cada 5
        const minute = new Date().getUTCMinutes();
        if (minute % 10 === 0) await scheduleDailyPlaybooks();
        if (minute % 5 === 0) await (await import("@/lib/alerts.server")).runSlaAlerts().catch((e: Error) => console.error("sla:", e.message));
        await sweepPendingAiReplies();
        const jobs = await processJobs(30);
        const outbox = await processOutbox(30);
        const { processEmailQueue } = await import("@/lib/email.server");
        const emails = await processEmailQueue(30);
        await (await import("@/lib/email.server")).promoteScheduledCampaigns();
        return Response.json({ ok: true, jobs: jobs.length, outbox: outbox.length, emails: emails.length });
      },
    },
  },
});
