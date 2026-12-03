import { useCallback, useEffect, useRef } from "react";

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
