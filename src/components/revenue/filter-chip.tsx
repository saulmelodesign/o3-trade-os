import { X } from "lucide-react";
export function FilterChip({ label, onRemove }: { label: string; onRemove?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border bg-card px-3 py-1 text-xs">
      {label}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remover filtro ${label}`} className="rounded-full p-0.5 hover:bg-muted"><X className="h-3 w-3" /></button>
      )}
    </span>
  );
}
