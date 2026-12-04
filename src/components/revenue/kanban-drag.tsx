import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Rolagem horizontal automática do quadro enquanto um card é arrastado perto das bordas,
 * para levar o card a colunas fora da tela sem soltar.
 */
export function useAutoScroll(active: boolean) {
  const el = useRef<HTMLDivElement | null>(null);
  const x = useRef<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const onOver = (e: DragEvent) => { x.current = e.clientX; };
    document.addEventListener("dragover", onOver);
    let raf = 0;
    const tick = () => {
      const box = el.current?.getBoundingClientRect();
      if (box && x.current != null) {
        const edge = 80;
        if (x.current < box.left + edge) el.current!.scrollLeft -= Math.ceil(((box.left + edge - x.current) / edge) * 18);
        else if (x.current > box.right - edge) el.current!.scrollLeft += Math.ceil(((x.current - (box.right - edge)) / edge) * 18);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("dragover", onOver); x.current = null; };
  }, [active]);
  return useCallback((node: HTMLDivElement | null) => { el.current = node; }, []);
}

/** Ref do quadro que também guarda o elemento (para o navegador flutuante). */
export function useKanbanScroller(dragging: boolean) {
  const auto = useAutoScroll(dragging);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => { auto(node); setEl(node); }, [auto]);
  return { ref, el };
}

/**
 * Navegador flutuante do kanban: fica fixo no rodapé da tela com setas e um mini-mapa arrastável,
 * para rolar o quadro na horizontal sem precisar descer até a barra de rolagem.
 */
export function KanbanNavigator({ el }: { el: HTMLDivElement | null }) {
  const [m, setM] = useState({ left: 0, width: 1, total: 1 });
  const track = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  useEffect(() => {
    if (!el) return;
    const read = () => setM({ left: el.scrollLeft, width: el.clientWidth, total: el.scrollWidth });
    read();
    el.addEventListener("scroll", read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    for (const c of Array.from(el.children)) ro.observe(c);
    window.addEventListener("resize", read);
    return () => { el.removeEventListener("scroll", read); ro.disconnect(); window.removeEventListener("resize", read); };
  }, [el]);
  if (!el || m.total <= m.width + 4) return null;
  const ratio = m.width / m.total;
  const pos = m.left / (m.total - m.width);
  const step = Math.max(260, m.width * 0.8);
  const go = (dx: number) => el.scrollBy({ left: dx, behavior: "smooth" });
  const fromTrack = (clientX: number) => {
    const box = track.current?.getBoundingClientRect();
    if (!box) return;
    const thumb = box.width * ratio;
    const x = Math.min(Math.max(clientX - box.left - thumb / 2, 0), box.width - thumb);
    el.scrollLeft = (x / (box.width - thumb || 1)) * (m.total - m.width);
  };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center" aria-label="Navegar pelo quadro">
      <div className="pointer-events-auto flex items-center gap-2 rounded-full border bg-card/95 px-2 py-1.5 shadow-lg backdrop-blur">
        <button type="button" aria-label="Rolar para a esquerda" disabled={m.left <= 0} onClick={() => go(-step)} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
        <div
          ref={track}
          role="scrollbar"
          aria-controls="kanban"
          aria-orientation="horizontal"
          aria-valuenow={Math.round(pos * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === "ArrowRight") go(step / 2); if (e.key === "ArrowLeft") go(-step / 2); }}
          onPointerDown={(e) => {
            const box = track.current!.getBoundingClientRect();
            const thumbLeft = box.left + (box.width - box.width * ratio) * pos;
            if (e.clientX >= thumbLeft && e.clientX <= thumbLeft + box.width * ratio) drag.current = { x: e.clientX, left: el.scrollLeft };
            else fromTrack(e.clientX);
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const box = track.current!.getBoundingClientRect();
            el.scrollLeft = drag.current.left + ((e.clientX - drag.current.x) / (box.width - box.width * ratio || 1)) * (m.total - m.width);
          }}
          onPointerUp={() => { drag.current = null; }}
          className="relative h-3 w-56 cursor-pointer rounded-full bg-muted sm:w-80"
        >
          <span className="absolute inset-y-0 rounded-full bg-primary/70 transition-[left] duration-75" style={{ width: `${ratio * 100}%`, left: `${(1 - ratio) * pos * 100}%` }} />
        </div>
        <button type="button" aria-label="Rolar para a direita" disabled={m.left >= m.total - m.width - 1} onClick={() => go(step)} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
