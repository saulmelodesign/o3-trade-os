export function combineSelectValues(current: string[], incoming: string[], multiple: boolean): string[] {
  return multiple ? [...new Set([...current, ...incoming])] : current.length ? current : incoming.slice(0, 1);
}
