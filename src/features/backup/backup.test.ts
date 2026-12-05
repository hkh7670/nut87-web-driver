import { describe, expect, it } from 'vitest'
import { Nut87Emulator } from '../../hid/emulator/nut87Emulator.ts'
import { Nut87Client } from '../../hid/nut87Client.ts'
import { HidTransport } from '../../hid/transport.ts'
import { createBackup, parseBackup, restoreBackup } from './backup.ts'

function setup() {
  const emulator = new Nut87Emulator()
  const client = new Nut87Client({ transport: new HidTransport(emulator.device), bulkTransport: null, connection: 'usb' })
  return { emulator, client }
}

describe('backup', () => {
  it('serializes a snapshot to JSON and parses it back', async () => {
    const { client } = setup()
    const snapshot = await client.initialize()

    const text = JSON.stringify(createBackup(snapshot, new Date('2026-12-04T00:00:00Z')))
    const parsed = parseBackup(text)

    expect(parsed.format).toBe('nut87-backup')
    expect(parsed.firmwareVersion).toBe('1.20')
    expect(parsed.keymap).toHaveLength(1024)
  })

  it('restores every block to the keyboard', async () => {
    const source = setup()
    source.emulator.memory.keymap.set([2, 0, 5, 0], 49 * 4)
    source.emulator.memory.ledEffect[9] = 2
    await source.client.writeMacros([{ macroId: 1, actions: [{ kind: 'key', code: 4, isPress: true, delay: 10 }] }])
    const backup = createBackup(await source.client.initialize())
    const target = setup()

    await restoreBackup(target.client, parseBackup(JSON.stringify(backup)))

    expect([...target.emulator.memory.keymap]).toEqual([...source.emulator.memory.keymap])
    expect(target.emulator.memory.ledEffect[9]).toBe(2)
    expect(await target.client.readMacros()).toEqual(await source.client.readMacros())
  })

  it.each([
    ['not json', 'nope'],
    ['wrong format', JSON.stringify({ format: 'other' })],
    ['short keymap', JSON.stringify({ format: 'nut87-backup', version: 1, keymap: 'ab' })],
  ])('rejects %s', (_name, text) => {
    expect(() => parseBackup(text)).toThrow()
  })

  it('records the keyboard model and rejects a backup of another model', async () => {
    const backup = createBackup(await setup().client.initialize())

    expect(backup.model).toBe('NUT87')
    expect(() => parseBackup(JSON.stringify({ ...backup, model: 'NUT75' }))).toThrow()
  })

  it('writes nothing when the macros do not fit the keyboard', async () => {
    const backup = createBackup(await setup().client.initialize())
    const action = { kind: 'key' as const, code: 4, isPress: true, delay: 10 }
    const tooBig = { ...backup, macros: [{ macroId: 0, actions: Array.from({ length: 300 }, () => action) }] }
    const target = setup()
    await target.client.readDeviceInfo()
    const before = target.emulator.sentPackets.length

    await expect(restoreBackup(target.client, parseBackup(JSON.stringify(tooBig)))).rejects.toThrow(RangeError)
    expect(target.emulator.sentPackets.slice(before).map((p) => p[1])).not.toContain(0x22)
  })
})
