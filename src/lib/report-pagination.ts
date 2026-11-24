/** Complete, deterministic server scan in bounded pages; never silently return an incomplete total. */
export async function readReportPages<T>(
  fetchPage: (offset: number, size: number) => Promise<{ rows: T[]; error?: string | null }>,
  size = 500,
  max = 50000,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const page = await fetchPage(rows.length, size);
    if (page.error) throw new Error(page.error);
    rows.push(...page.rows);
    if (page.rows.length < size) return rows;
    if (rows.length >= max)
      throw new Error(
        "Relatório excedeu 50 mil negócios. É necessário usar agregação no banco para este volume.",
      );
  }
}
