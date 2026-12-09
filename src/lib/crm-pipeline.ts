export type PipelineChoice = { id: string; name: string; is_default: boolean };

/** A escolha explícita prevalece; sem ela, abre o pipeline de vendas da O3 Trade. */
export function chooseCrmPipeline(pipelines: PipelineChoice[], selected?: string | null) {
  if (selected === "all") return null;
  return pipelines.find((p) => p.id === selected)?.id
    ?? pipelines.find((p) => /^o3\s*trade\s*[-–—]\s*pipeline de vendas$/i.test(p.name.trim()))?.id
    ?? pipelines.find((p) => p.is_default)?.id
    ?? pipelines[0]?.id
    ?? null;
}
