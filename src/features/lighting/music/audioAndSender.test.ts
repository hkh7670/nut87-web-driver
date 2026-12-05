import { describe, expect, it, vi } from 'vitest'
import { createLoudnessNormalizer } from './audioLevel.ts'
import { createFrameSender } from './frameSender.ts'

describe('createLoudnessNormalizer', () => {
  it('treats silence as 0', () => {
    expect(createLoudnessNormalizer()(new Float32Array(64))).toBe(0)
  })

  it('reports a sudden loud sound near the top of the scale', () => {
    const normalize = createLoudnessNormalizer()
    expect(normalize(new Float32Array(64).fill(0.5))).toBe(1000)
  })

  it('reads a quieter sound after a loud one as part of the scale', () => {
    const normalize = createLoudnessNormalizer()
    for (let i = 0; i < 20; i++) normalize(new Float32Array(64).fill(0.5))
    const quieter = normalize(new Float32Array(64).fill(0.25))
    expect(quieter).toBeGreaterThan(400)
    expect(quieter).toBeLessThan(600)
  })
})

describe('createFrameSender', () => {
  it('sends only the newest frame queued while a send is in flight', async () => {
    const sent: number[] = []
    let release = () => {}
    const send = vi.fn((frame: number) => {
      sent.push(frame)
      return frame === 1 ? new Promise<void>((resolve) => (release = resolve)) : Promise.resolve()
    })
    const sender = createFrameSender(send, () => {})

    sender.push(1)
    sender.push(2)
    sender.push(3)
    release()
    await vi.waitFor(() => expect(sent).toEqual([1, 3]))
  })

  it('reports errors and keeps going', async () => {
    const onError = vi.fn()
    const sender = createFrameSender(() => Promise.reject(new Error('boom')), onError)
    sender.push(1)
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1))
  })
})

describe('createFrameSender dispose', () => {
  it('drops the pending frame after dispose', async () => {
    const sent: number[] = []
    let release = () => {}
    const sender = createFrameSender((frame: number) => {
      sent.push(frame)
      return new Promise<void>((resolve) => (release = resolve))
    }, () => {})
    sender.push(1)
    sender.push(2)
    sender.dispose()
    release()
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(sent).toEqual([1])
    sender.push(3)
    expect(sent).toEqual([1])
  })

  it('stops after the first error so the same failure is reported once', async () => {
    const onError = vi.fn()
    let reject: (error: Error) => void = () => {}
    const sender = createFrameSender(() => new Promise<void>((_, r) => (reject = r)), onError)
    sender.push(1)
    sender.push(2)
    reject(new Error('boom'))
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(onError).toHaveBeenCalledTimes(1)
  })
})
