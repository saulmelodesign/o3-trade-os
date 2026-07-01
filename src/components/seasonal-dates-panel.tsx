// Painel de datas comemorativas (Brasil), inspirado no layout solicitado.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CalendarDays } from "lucide-react";
import { listSeasonalDates } from "@/lib/seasonal.functions";
import { cn } from "@/lib/utils";

const WEEKDAY = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SAB"];
const MONTH_SHORT = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

export function SeasonalDatesPanel({ onPick }: { onPick?: (label: string) => void } = {}) {
  const fn = useServerFn(listSeasonalDates);
  const q = useQuery({ queryKey: ["seasonal-dates"], queryFn: () => fn() });
  const [search, setSearch] = useState("");

  const today = new Date();
  const sorted = useMemo(() => {
    const all = q.data ?? [];
    const filtered = search.trim() ? all.filter((d) => d.label.toLowerCase().includes(search.toLowerCase())) : all;
    // ordena por proximidade a hoje
    return [...filtered].sort((a, b) => {
      const da = nextOccurrence(a.month, a.day, today).getTime();
      const db = nextOccurrence(b.month, b.day, today).getTime();
      return da - db;
    });
  }, [q.data, search, today]);

  return (
    <Card className="border-border/60">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <CalendarDays className="h-4 w-4 text-primary" />
          Datas Sazonais
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Digite o nome da data" className="h-8 text-xs" />
        <ScrollArea className="h-[360px] rounded-md border">
          <div className="divide-y">
            {sorted.map((d) => {
              const isToday = d.month === today.getMonth() + 1 && d.day === today.getDate();
              const next = nextOccurrence(d.month, d.day, today);
              const weekday = WEEKDAY[next.getDay()];
              return (
                <button
                  key={d.id}
                  onClick={() => onPick?.(d.label)}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2 text-left text-xs hover:bg-muted/50",
                    isToday && "bg-primary text-primary-foreground hover:bg-primary/90",
                  )}
                >
                  <div className={cn("flex flex-col items-center leading-none", isToday ? "text-primary-foreground" : "text-muted-foreground")}>
                    <span className="text-base font-bold">{d.day}</span>
                    <span className="text-[10px]">{weekday}</span>
                  </div>
                  <div className="flex-1">
                    <p className={cn("font-medium leading-tight", isToday ? "text-primary-foreground" : "text-foreground")}>{d.label}</p>
                    {d.category && <p className={cn("text-[10px]", isToday ? "text-primary-foreground/80" : "text-muted-foreground")}>{MONTH_SHORT[d.month - 1]} · {d.category}</p>}
                  </div>
                  {isToday && <span className="text-[10px] font-semibold">← Hoje</span>}
                </button>
              );
            })}
            {sorted.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">Nenhuma data encontrada</p>}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

function nextOccurrence(month: number, day: number, from: Date): Date {
  const candidate = new Date(from.getFullYear(), month - 1, day);
  if (candidate < new Date(from.getFullYear(), from.getMonth(), from.getDate())) {
    candidate.setFullYear(from.getFullYear() + 1);
  }
  return candidate;
}
