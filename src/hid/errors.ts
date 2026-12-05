const hex = (value: number) => `0x${value.toString(16).padStart(2, '0')}`

export class ForbiddenCommandError extends Error {
  readonly cmd: number

  constructor(cmd: number) {
    super(`Command ${hex(cmd)} is not allowed`)
    this.name = 'ForbiddenCommandError'
    this.cmd = cmd
  }
}

export class HidTimeoutError extends Error {
  readonly cmd: number
  readonly attempts: number

  constructor(cmd: number, attempts: number) {
    super(`No response to command ${hex(cmd)} after ${attempts} attempt(s)`)
    this.name = 'HidTimeoutError'
    this.cmd = cmd
    this.attempts = attempts
  }
}

export class HidAbortError extends Error {
  constructor() {
    super('HID transfer aborted')
    this.name = 'HidAbortError'
  }
}

export class FirmwareCorruptedError extends Error {
  constructor() {
    super('The keyboard reports corrupted firmware')
    this.name = 'FirmwareCorruptedError'
  }
}
