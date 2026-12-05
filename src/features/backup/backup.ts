import { z } from 'zod'
import { encodeGameMode, decodeGameMode, GAME_MODE_SIZE } from '../../hid/codecs/gameMode.ts'
import { fromHex, toHex } from '../../hid/codecs/hex.ts'
import { decodeKeymap, encodeKeymap, KEYMAP_SIZE } from '../../hid/codecs/keymap.ts'
import {
  CUSTOM_LED_SIZE,
  decodeCustomLed,
  decodeLedEffect,
  encodeCustomLed,
  encodeLedEffect,
  LED_EFFECT_SIZE,
} from '../../hid/codecs/lighting.ts'
import type { DeviceSnapshot, Nut87Client } from '../../hid/nut87Client.ts'

const BACKUP_FORMAT = 'nut87-backup'
const BACKUP_VERSION = 1
/** 이 앱은 NUT87 전용이다. 다른 모델의 바이트가 기록되지 않도록 모델을 함께 저장하고 검증한다. */
const BACKUP_MODEL = 'NUT87'

const hexOfSize = (bytes: number) =>
  z
    .string()
    .length(bytes * 2)
    .regex(/^[0-9a-f]*$/i)

const macroActionSchema = z.object({
  kind: z.enum(['key', 'mouse']),
  code: z.number().int().min(0).max(255),
  isPress: z.boolean(),
  delay: z.number().int().min(0).max(0xffff),
})

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  model: z.literal(BACKUP_MODEL),
  createdAt: z.string(),
  firmwareVersion: z.string(),
  gameMode: hexOfSize(GAME_MODE_SIZE),
  keymap: hexOfSize(KEYMAP_SIZE),
  fnKeymap: hexOfSize(KEYMAP_SIZE),
  ledEffect: hexOfSize(LED_EFFECT_SIZE),
  customLed: hexOfSize(CUSTOM_LED_SIZE),
  macros: z.array(z.object({ macroId: z.number().int().min(0).max(99), actions: z.array(macroActionSchema) })),
})

export type Backup = z.infer<typeof backupSchema>

/** 장치에서 읽은 설정 전체를, 장치에 쓰는 형식 그대로의 바이트(hex)로 담은 백업 객체로 만든다. */
export function createBackup(snapshot: DeviceSnapshot, now = new Date()): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    model: BACKUP_MODEL,
    createdAt: now.toISOString(),
    firmwareVersion: snapshot.deviceInfo.version,
    gameMode: toHex(encodeGameMode(snapshot.gameMode)),
    keymap: toHex(encodeKeymap(snapshot.keymap)),
    fnKeymap: toHex(encodeKeymap(snapshot.fnKeymap)),
    ledEffect: toHex(encodeLedEffect(snapshot.ledEffect)),
    customLed: toHex(encodeCustomLed(snapshot.customLed)),
    macros: snapshot.macros,
  }
}

/** 백업 파일 내용을 검증한다. 형식이 맞지 않으면 예외를 던진다. */
export function parseBackup(text: string): Backup {
  return backupSchema.parse(JSON.parse(text))
}

/**
 * 백업을 키보드에 쓴다.
 * - 매크로는 용량 초과로 거부될 수 있는 유일한 블록이라 맨 먼저 써서, 거부되면 아무것도 바뀌지 않게 한다.
 * - 보고율 변경은 키보드를 재연결시킬 수 있어 설정 블록을 마지막에 쓴다.
 * 중간에 통신이 실패하면 일부만 복원될 수 있으므로 호출한 쪽에서 장치를 다시 읽어야 한다.
 */
export async function restoreBackup(client: Nut87Client, backup: Backup): Promise<void> {
  await client.writeMacros(backup.macros)
  await client.writeKeymap('base', decodeKeymap(fromHex(backup.keymap)))
  await client.writeKeymap('fn', decodeKeymap(fromHex(backup.fnKeymap)))
  await client.writeCustomLed(decodeCustomLed(fromHex(backup.customLed)))
  await client.writeLedEffect(decodeLedEffect(fromHex(backup.ledEffect)))
  await client.writeGameMode(decodeGameMode(fromHex(backup.gameMode)))
}

export function backupFileName(backup: Backup): string {
  return `nut87-backup-${backup.createdAt.replace(/[:.]/g, '-')}.json`
}
