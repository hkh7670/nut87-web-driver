import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useDeviceStore } from '../store/deviceStore.ts'

interface RequireDeviceProps {
  children: ReactNode
}

/** 키보드가 준비되지 않았으면 홈으로 보낸다 */
export function RequireDevice({ children }: RequireDeviceProps) {
  const status = useDeviceStore((s) => s.status)
  if (status !== 'ready') return <Navigate to="/" replace />
  return children
}
