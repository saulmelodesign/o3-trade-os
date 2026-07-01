import { createServerFn } from "@tanstack/react-start";

export type SeasonalDate = { id: string; month: number; day: number; label: string; category: string | null };

export const listSeasonalDates = createServerFn({ method: "GET" }).handler(async (): Promise<SeasonalDate[]> => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("seasonal_dates").select("id, month, day, label, category").order("month").order("day");
  if (error) throw new Error(error.message);
  return (data ?? []) as SeasonalDate[];
});
