// Detecta links de YouTube em um texto e mostra a thumbnail.
import { useMemo } from "react";

function extractYoutubeId(text: string): string | null {
  const m = text.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : null;
}

export function YoutubePreview({ text }: { text: string }) {
  const id = useMemo(() => extractYoutubeId(text), [text]);
  if (!id) return null;
  return (
    <a href={`https://youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border bg-card">
      <img src={`https://img.youtube.com/vi/${id}/hqdefault.jpg`} alt="YouTube" className="aspect-video w-full object-cover" />
      <div className="px-2 py-1 text-xs text-muted-foreground">youtube.com/{id}</div>
    </a>
  );
}
