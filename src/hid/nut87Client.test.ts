import { describe, expect, it } from 'vitest'
import { NUT87_KEYS } from '../config/nut87.ts'
import { Cmd, FactoryResetType } from './commands.ts'
import { Nut87Emulator } from './emulator/nut87Emulator.ts'
import { Nut87Client } from './nut87Client.ts'
import { HidTransport } from './transport.ts'

function setup(options: ConstructorParameters<typeof Nut87Emulator>[0] = {}) {
  const emulator = new Nut87Emulator(options)
  const client = new Nut87Client({
    transport: new HidTransport(emulator.device),
    bulkTransport: emulator.bulkDevice ? new HidTransport(emulator.bulkDevice) : null,
    connection: emulator.connection,
  })
  return { emulator, client }
}

const sentCommands = (emulator: Nut87Emulator) => [...new Set(emulator.sentPackets.map((p) => p[1]))]

describe('Nut87Client.initialize', () => {
  it('reads every block in the official order', async () => {
    const { emulator, client } = setup()

    const snapshot = await client.initialize()

    expect(sentCommands(emulator)).toEqual([0x10, 0x11, 0x12, 0x16, 0x1c, 0x13, 0x14, 0x15])
    expect(snapshot.deviceInfo.version).toBe('1.20')
    expect(snapshot.keymap).toHaveLength(128)
    expect(snapshot.fnKeymap[1]).toEqual({ page: 'CONSUMER', usage: 404 })
    expect(snapshot.functionIds).toContain(11)
    expect(snapshot.macros).toEqual([])
  })

  it('stops after device info when the firmware reports corruption', async () => {
    const { emulator, client } = setup()
    emulator.memory.deviceInfo[32] = 1

    await expect(client.initialize()).rejects.toThrow(/firmware/i)
    expect(sentCommands(emulator)).toEqual([0x10])
  })
})

describe('Nut87Client writes', () => {
  it('writes the base and Fn layers to their own commands', async () => {
    const { emulator, client } = setup()
    const slots = Array.from({ length: 128 }, () => null)
    const base = slots.map((s, i) => (i === 49 ? ({ page: 'KEYBOARD', modifier: 0, code: 5 } as const) : s))

    await client.writeKeymap('base', base)
    await client.writeKeymap('fn', slots)

    expect([...emulator.memory.keymap.slice(49 * 4, 49 * 4 + 4)]).toEqual([2, 0, 5, 0])
    expect(emulator.memory.fnKeymap.every((b) => b === 0)).toBe(true)
  })

  it('round-trips macros through device memory', async () => {
    const { client } = setup()
    const macros = [
      { macroId: 0, actions: [{ kind: 'key' as const, code: 4, isPress: true, delay: 20 }] },
      {
        macroId: 7,
        actions: [
          { kind: 'mouse' as const, code: 1, isPress: true, delay: 5 },
          { kind: 'mouse' as const, code: 1, isPress: false, delay: 0 },
        ],
      },
    ]

    await client.writeMacros(macros)

    expect(await client.readMacros()).toEqual(macros)
  })

  it('preserves unknown game mode bytes when changing a setting', async () => {
    const { emulator, client } = setup()
    emulator.memory.gameMode[30] = 0x42
    const mode = await client.readGameMode()

    await client.writeGameMode({ ...mode, keyDelay: 5 })

    expect(emulator.memory.gameMode[4]).toBe(5)
    expect(emulator.memory.gameMode[30]).toBe(0x42)
  })

  it('sends a factory reset as a single packet with the type in byte 2', async () => {
    const { emulator, client } = setup()

    await client.factoryReset(FactoryResetType.ALL)

    const reset = emulator.sentPackets.filter((p) => p[1] === Cmd.SET_FACTORY_RESET)
    expect(reset).toHaveLength(1)
    expect(reset[0][2]).toBe(255)
  })
})

describe('Nut87Client.readLiveColors', () => {
  it('reads per-slot colors over USB', async () => {
    const { client } = setup()
    await client.initialize()

    const { colors } = await client.readLiveColors()

    expect(colors.get(49)).toEqual({ r: 255, g: 96, b: 0 })
  })

  it('uses 0x3B with key ids over 2.4G on 64-byte packets (lightingVersion 1) and reports battery', async () => {
    const { emulator, client } = setup({ connection: '2.4g', battery: 55 })
    await client.initialize()

    const { colors, battery } = await client.readLiveColors()

    expect(sentCommands(emulator)).toContain(0x3b)
    expect(battery).toBe(55)
    expect(colors.size).toBe(NUT87_KEYS.length)
    expect(colors.get(NUT87_KEYS[0].value)).toEqual({ r: 248, g: 96, b: 0 })
  })

  it('uses chunked 0x37 over 2.4G on 32-byte packets', async () => {
    const { emulator, client } = setup({ connection: '2.4g', battery: 40, reportCount: 32 })
    await client.initialize()

    const { colors, battery } = await client.readLiveColors()

    expect(sentCommands(emulator)).toContain(0x37)
    expect(battery).toBe(40)
    expect(colors.get(NUT87_KEYS[0].value)).toEqual({ r: 248, g: 96, b: 0 })
  })
})

describe('Nut87Client.uploadGif', () => {
  it('sends chunks to the bulk interface over USB with an index header', async () => {
    const { emulator, client } = setup({ hasBulkInterface: true })
    const progress: number[] = []

    await client.uploadGif({ frames: 2, delay: 50, colors: Array.from({ length: 2 * 87 }, () => ({ r: 1, g: 2, b: 3 })) }, (p) =>
      progress.push(p),
    )

    expect(emulator.gifChunks.length).toBeGreaterThan(0)
    expect([...emulator.gifChunks[0].slice(0, 6)]).toEqual([0xaa, 0x42, 0, 0, 0, 1])
    expect([...emulator.gifChunks[0].slice(8, 12)]).toEqual([2, 0, 50, 0])
    expect(progress.at(-1)).toBe(100)
  })

  it('falls back to the control interface when there is no bulk interface (real NUT87)', async () => {
    const { emulator, client } = setup()

    await client.uploadGif({ frames: 1, delay: 50, colors: Array.from({ length: 87 }, () => ({ r: 1, g: 2, b: 3 })) }, () => {})

    expect(emulator.bulkDevice).toBeNull()
    expect(emulator.gifChunks.length).toBeGreaterThan(0)
    expect(emulator.gifChunks[0]).toHaveLength(64)
  })
})

describe('Nut87Client.sendMusicFrame', () => {
  it('streams [ledId, r, g, b] chunks with the level in byte 5 over USB', async () => {
    const { emulator, client } = setup()
    const frame = NUT87_KEYS.map((key) => ({ slot: key.value, color: { r: 9, g: 8, b: 7 } }))

    await client.sendMusicFrame(frame, 3)

    const packets = emulator.musicFrames
    expect(packets.length).toBe(Math.ceil((87 * 4) / (emulator.reportCount - 8)))
    expect(packets[0][5]).toBe(3)
    expect([...packets[0].slice(8, 12)]).toEqual([0, 9, 8, 7])
    expect(packets.at(-1)?.[6]).toBe(1)
  })
})

describe('Nut87Client macro safety', () => {
  const action = { kind: 'key' as const, code: 4, isPress: true, delay: 10 }

  it('refuses to write macros larger than the device macro space', async () => {
    const { emulator, client } = setup()
    await client.initialize()
    const before = emulator.sentPackets.length
    const huge = [{ macroId: 0, actions: Array.from({ length: 300 }, () => action) }]

    await expect(client.writeMacros(huge)).rejects.toThrow(RangeError)
    expect(emulator.sentPackets.length).toBe(before)
  })

  it('skips a macro whose pointer is outside the macro space and reports it', async () => {
    const { emulator, client } = setup()
    await client.initialize()
    await client.writeMacros([{ macroId: 1, actions: [action] }])
    emulator.memory.macro.set([0xff, 0xff, 0, 0], 5 * 4)

    const result = await client.readMacrosWithErrors()

    expect(result.macros.map((m) => m.macroId)).toEqual([1])
    expect(result.unreadableMacroIds).toEqual([5])
  })
})
