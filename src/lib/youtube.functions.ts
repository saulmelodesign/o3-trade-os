import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Título e canal oficiais do vídeo via oEmbed do YouTube (sem chave).
export const getYoutubeInfo = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{11}$/) }).parse(d))
  .handler(async ({ data }): Promise<{ title: string | null; author: string | null }> => {
    try {
      const r = await fetch(
        `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${data.id}`)}`,
      );
      if (!r.ok) return { title: null, author: null };
      const j = (await r.json()) as { title?: string; author_name?: string };
      return { title: j.title ?? null, author: j.author_name ?? null };
    } catch {
      return { title: null, author: null };
    }
  });
