import type { MouseEvent } from 'react'

export const EMPTY_SELECTION: ReadonlySet<number> = new Set()

/** 클릭은 그 키만 선택, Ctrl/⌘/Shift 클릭은 선택에 넣거나 뺀다 */
export function nextSelection(current: ReadonlySet<number>, value: number, event: MouseEvent): ReadonlySet<number> {
  if (!(event.ctrlKey || event.metaKey || event.shiftKey)) return new Set([value])
  const next = new Set(current)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}
