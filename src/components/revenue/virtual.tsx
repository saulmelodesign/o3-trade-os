// Listas longas: só desenha as linhas visíveis (mantém o navegador leve com milhares de itens).
import { useRef, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

export function VirtualList<T>({ items, estimate, render, className, getKey }: { items: T[]; estimate: number; render: (item: T, i: number) => ReactNode; className?: string; getKey: (item: T) => string }) {
  const ref = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({ count: items.length, getScrollElement: () => ref.current, estimateSize: () => estimate, overscan: 8, getItemKey: (i) => getKey(items[i]!) });
  return (
    <div ref={ref} className={className}>
      <div style={{ height: v.getTotalSize(), position: "relative" }}>
        {v.getVirtualItems().map((r) => (
          <div key={r.key} data-index={r.index} ref={v.measureElement} style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${r.start}px)` }}>
            {render(items[r.index]!, r.index)}
          </div>
        ))}
      </div>
    </div>
  );
}
