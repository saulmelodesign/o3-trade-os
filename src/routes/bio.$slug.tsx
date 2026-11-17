import { createFileRoute } from "@tanstack/react-router";
import { getPublishedPage } from "@/lib/revenue-public.functions";
import { PublicPage } from "@/components/revenue/public-page";

export const Route = createFileRoute("/bio/$slug")({
  loader: ({ params }) => getPublishedPage({ data: { slug: params.slug, kind: "bio" } }).catch(() => null),
  head: ({ loaderData }) => {
    const t = loaderData?.content?.title ?? "Página";
    const d = loaderData?.content?.seo?.description ?? t;
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] };
  },
  component: () => <PublicPage data={Route.useLoaderData()} />,
});
