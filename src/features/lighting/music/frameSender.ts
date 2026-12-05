/**
 * 실시간 프레임 전송기. 보내는 중에 새 프레임이 오면 가장 최근 것 하나만 남겨 두었다가
 * 이전 전송이 끝나면 보낸다 (공식과 같다). 그래서 느린 2.4G에서도 대기열이 쌓이지 않는다.
 * 전송이 한 번 실패하거나 dispose하면 더는 보내지 않는다 (같은 오류를 반복해 알리지 않도록).
 */
export function createFrameSender<T>(send: (frame: T) => Promise<void>, onError: (error: unknown) => void) {
  let isSending = false
  let isDisposed = false
  let pending: { frame: T } | null = null

  const flush = async (frame: T) => {
    isSending = true
    try {
      await send(frame)
    } catch (error) {
      if (!isDisposed) {
        isDisposed = true
        onError(error)
      }
    } finally {
      isSending = false
      const next = pending
      pending = null
      if (next && !isDisposed) void flush(next.frame)
    }
  }

  return {
    push(frame: T): void {
      if (isDisposed) return
      if (isSending) {
        pending = { frame }
        return
      }
      void flush(frame)
    },
    dispose(): void {
      isDisposed = true
      pending = null
    },
  }
}
