/** 공식 음량 정규화 상수 */
const MIN_REFERENCE = 0.01
const RISE = 0.3
const FALL = 0.008
const NOISE_FLOOR = 5
const MAX_LOUDNESS = 1000

/**
 * 최근 최대 음량에 맞춰 0~1000으로 정규화한다 (공식 _ae/N7).
 * 소리가 커지면 기준을 빠르게, 작아지면 천천히 따라가서 음량이 작아도 반응이 보인다.
 */
export function createLoudnessNormalizer(): (samples: Float32Array) => number {
  let reference = MIN_REFERENCE
  return (samples) => {
    let peak = 0
    let sumSquares = 0
    for (const sample of samples) {
      const value = Math.abs(sample)
      peak = Math.max(peak, value)
      sumSquares += value * value
    }
    const rms = samples.length ? Math.sqrt(sumSquares / samples.length) : 0
    const energy = peak * 0.6 + rms * 0.4
    reference = energy > reference ? reference * 0.7 + energy * RISE : reference * (1 - FALL) + energy * FALL
    reference = Math.max(reference, MIN_REFERENCE)
    const loudness = Math.min(MAX_LOUDNESS, Math.round((energy / reference) * MAX_LOUDNESS))
    return loudness <= NOISE_FLOOR ? 0 : loudness
  }
}

export class NoAudioTrackError extends Error {}

/** 화면 공유의 오디오(시스템 또는 탭 소리)를 받아 음량을 잰다 (공식 A7) */
export class SystemAudioMeter {
  private stream: MediaStream | null = null
  private context: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private samples: Float32Array<ArrayBuffer> | null = null
  private readonly normalize = createLoudnessNormalizer()

  get isRunning(): boolean {
    return this.stream !== null
  }

  /** 사용자가 공유를 멈추면 onEnded가 불린다 */
  async start(onEnded: () => void): Promise<void> {
    if (this.stream) return
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
    const audioTracks = stream.getAudioTracks()
    if (audioTracks.length === 0) {
      stream.getTracks().forEach((track) => track.stop())
      throw new NoAudioTrackError()
    }
    // 영상은 필요 없으므로 바로 멈춘다 (공식과 같다)
    stream.getVideoTracks().forEach((track) => track.stop())
    const context = new AudioContext()
    const analyser = context.createAnalyser()
    analyser.fftSize = 2048
    analyser.smoothingTimeConstant = 0.75
    context.createMediaStreamSource(stream).connect(analyser)
    audioTracks.forEach((track) => track.addEventListener('ended', onEnded, { once: true }))
    this.stream = stream
    this.context = context
    this.analyser = analyser
    this.samples = new Float32Array(analyser.fftSize)
  }

  /** 지금 음량 0~1000 */
  loudness(): number {
    if (!this.analyser || !this.samples) return 0
    this.analyser.getFloatTimeDomainData(this.samples)
    return this.normalize(this.samples)
  }

  stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop())
    if (this.context && this.context.state !== 'closed') void this.context.close()
    this.stream = null
    this.context = null
    this.analyser = null
    this.samples = null
  }
}
