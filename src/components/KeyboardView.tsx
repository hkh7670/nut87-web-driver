import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import { NUT87_KEYS, NUT87_LAYOUT_SIZE, type KeyDef } from '../config/nut87.ts'
import './keyboardView.css'

export interface KeyboardViewProps {
  renderLabel: (key: KeyDef) => ReactNode
  selected: ReadonlySet<number>
  /** 바꿀 수 없는 키 */
  isDisabled?: (key: KeyDef) => boolean
  /** 기본과 다른 동작이 지정된 키 */
  isMarked?: (key: KeyDef) => boolean
  onKeyClick: (key: KeyDef, event: MouseEvent) => void
  onKeyContextMenu?: (key: KeyDef, event: MouseEvent) => void
  /** 마우스를 올렸을 때 보여 줄 전체 이름 (긴 이름이 잘릴 때) */
  getTitle?: (key: KeyDef) => string
  /** 키 아래쪽에 표시할 조명 색 (CSS 색 문자열) */
  getKeyColor?: (key: KeyDef) => string | undefined
  /** 스크린리더용 이름 */
  ariaLabel: string
}

/** NUT87 텐키리스 배열을 그린다. 좌표 단위는 1키 폭이다. */
export function KeyboardView({
  renderLabel,
  selected,
  isDisabled,
  isMarked,
  onKeyClick,
  onKeyContextMenu,
  getTitle,
  getKeyColor,
  ariaLabel,
}: KeyboardViewProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="keyboard-view"
      style={{ '--layout-w': NUT87_LAYOUT_SIZE.width, '--layout-h': NUT87_LAYOUT_SIZE.height } as CSSProperties}
    >
      {NUT87_KEYS.map((key) => {
        const disabled = isDisabled?.(key) ?? false
        const classes = ['keyboard-key', selected.has(key.value) && 'is-selected', isMarked?.(key) && 'is-marked']
        return (
          <button
            key={key.value}
            type="button"
            className={classes.filter(Boolean).join(' ')}
            style={{ '--x': key.x, '--y': key.y, '--w': key.w, '--key-color': getKeyColor?.(key) } as CSSProperties}
            disabled={disabled}
            aria-pressed={selected.has(key.value)}
            aria-label={key.label}
            title={getTitle?.(key)}
            data-key-value={key.value}
            onClick={(event) => onKeyClick(key, event)}
            onContextMenu={(event) => onKeyContextMenu?.(key, event)}
          >
            <span className="keyboard-key-label">{renderLabel(key)}</span>
            {getKeyColor && <span className="keyboard-key-color" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}
