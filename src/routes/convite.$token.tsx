import { createFileRoute } from "@tanstack/react-router";
import { getPublicInvite } from "@/lib/invites.functions";
import { fmtSaoPaulo, googleCalendarUrl, outlookCalendarUrl, safeUrl } from "@/lib/ics";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/convite/$token")({
  loader: ({ params }) => getPublicInvite({ data: { token: params.token } }).catch(() => null),
  head: () => ({ meta: [
    { title: "Convite de reunião — O3 Trade" }, { name: "description", content: "Adicione a reunião com a O3 Trade à sua agenda." },
    { name: "robots", content: "noindex" }, { property: "og:title", content: "Convite de reunião — O3 Trade" },
    { property: "og:description", content: "Adicione a reunião com a O3 Trade à sua agenda." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: InvitePage,
});

function InvitePage() {
  const inv = Route.useLoaderData();
  const { token } = Route.useParams();
  if (!inv) return <main className="mx-auto max-w-md p-8 text-center"><h1 className="text-lg font-semibold">Convite indisponível</h1><p className="mt-2 text-sm text-muted-foreground">O link expirou ou não existe.</p></main>;
  const ev = { title: inv.title, start: new Date(inv.startsAt), end: new Date(inv.endsAt), location: inv.location, description: inv.meetingUrl ? `Link: ${inv.meetingUrl}` : null };
  const cancelled = inv.status === "cancelado";
  const meet = safeUrl(inv.meetingUrl);
  return (
    <main className="mx-auto max-w-md p-6">
      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">O3 Trade · convite</p>
        <h1 className="mt-1 text-xl font-semibold">{inv.title}</h1>
        {cancelled && <p className="mt-2 text-sm font-medium text-destructive">Esta reunião foi cancelada.</p>}
        <p className="mt-3 text-sm">{fmtSaoPaulo(ev.start)} <span className="text-muted-foreground">(horário de Brasília)</span></p>
        <p className="text-sm text-muted-foreground">Duração: {Math.round((ev.end.getTime() - ev.start.getTime()) / 60000)} min</p>
        {inv.location && <p className="mt-2 text-sm">Local: {inv.location}</p>}
        {meet && <p className="mt-2 text-sm">Link da reunião: <a className="text-primary underline" href={meet} rel="noopener noreferrer">{meet}</a></p>}
        {!cancelled && (
          <div className="mt-5 flex flex-col gap-2">
            <Button asChild><a href={`/api/public/convite/${token}`} download="convite.ics">Baixar .ics</a></Button>
            <Button asChild variant="outline"><a href={googleCalendarUrl(ev)} target="_blank" rel="noopener noreferrer">Adicionar no Google Agenda</a></Button>
            <Button asChild variant="outline"><a href={outlookCalendarUrl(ev)} target="_blank" rel="noopener noreferrer">Adicionar no Outlook</a></Button>
          </div>
        )}
        <p className="mt-4 text-xs text-muted-foreground">Se a reunião for remarcada, baixe o convite de novo: agendas já importadas podem precisar de atualização manual.</p>
      </div>
    </main>
  );
}
