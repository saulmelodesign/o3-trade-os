// Worker do O3 Trade OS (cron a cada minuto): jobs, fila de envio de WhatsApp (Z-API), fila de e-mail (Resend) e playbook diário.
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
        return Response.json({
          ok: true,
          jobs: jobs.length,
          outbox: outbox.length,
          emails: emails.length,
        });
      },
    },
  },
});
