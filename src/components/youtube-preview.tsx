// Detecta links de YouTube em um texto e mostra o player oficial (carrega ao clicar) com o título real.
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getYoutubeInfo } from "@/lib/youtube.functions";

export function extractYoutubeId(text: string): string | null {
  const m = text.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

export function YoutubePreview({ text, className }: { text: string; className?: string }) {
  const id = useMemo(() => extractYoutubeId(text), [text]);
  const [playing, setPlaying] = useState(false);
  useEffect(() => setPlaying(false), [id]);
  const infoFn = useServerFn(getYoutubeInfo);
  const info = useQuery({
    queryKey: ["yt-info", id],
    queryFn: () => infoFn({ data: { id: id! } }),
    enabled: Boolean(id),
    staleTime: Infinity,
  });
  if (!id) return null;
  return (
    <div className={`overflow-hidden rounded-md border bg-card text-card-foreground ${className ?? ""}`}>
      <div className="relative aspect-video w-full bg-muted">
        {playing ? (
          <iframe
            className="absolute inset-0 h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title={info.data?.title ?? "YouTube"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="group absolute inset-0 h-full w-full"
            aria-label="Reproduzir vídeo"
          >
            <img src={`https://img.youtube.com/vi/${id}/hqdefault.jpg`} alt="" className="h-full w-full object-cover" />
            <svg viewBox="0 0 68 48" className="absolute left-1/2 top-1/2 h-12 w-16 -translate-x-1/2 -translate-y-1/2 opacity-90 transition group-hover:opacity-100">
              <path d="M66.5 7.7c-.8-2.9-3-5.2-5.9-6C55.3.3 34 .3 34 .3s-21.3 0-26.6 1.4c-2.9.8-5.1 3.1-5.9 6C.1 13 .1 24 .1 24s0 11 1.4 16.3c.8 2.9 3 5.2 5.9 6C12.7 47.7 34 47.7 34 47.7s21.3 0 26.6-1.4c2.9-.8 5.1-3.1 5.9-6 1.4-5.3 1.4-16.3 1.4-16.3s0-11-1.4-16.3z" fill="red" />
              <path d="M45 24 27 14v20z" fill="white" />
            </svg>
          </button>
        )}
      </div>
      <a href={`https://youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer" className="block px-2 py-1.5 hover:underline">
        <span className="line-clamp-2 text-xs font-semibold">{info.data?.title ?? "Vídeo do YouTube"}</span>
        <span className="block text-[11px] text-muted-foreground">{info.data?.author ?? "youtube.com"}</span>
      </a>
    </div>
  );
}
