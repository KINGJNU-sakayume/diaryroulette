// 오늘의 미션을 정하고 저장하는 일. 화면(useTodayMission)과 분리해 IndexedDB만으로 테스트한다.
import { FREE_SPECIAL_ID, getMission, isSpecialEntry, type Mission, type RouletteMode } from '../data/missions'
import {
  getCooldownList, getJournal, getTodayMission, saveMissionDraw,
  type CooldownEntry, type JournalEntry, type TodayMissionRecord,
} from '../db/indexedDB'
import { availableMissions, cooldownsAfterDraw } from '../hooks/useCooldown'
import { drawExtraData } from './draw'

function pickMission(list: Mission[]): Mission {
  return list[Math.floor(Math.random() * list.length)]
}

function recordFor(today: string, mission: Mission, mode: RouletteMode, extra?: Record<string, unknown>): TodayMissionRecord {
  return {
    key: 'todayMission',
    date: today,
    missionId: mission.id,
    extraData: { ...drawExtraData(mission), rouletteMode: mode, ...extra },
  }
}

/** 휴식 목록을 읽지 못해도 룰렛은 돌 수 있어야 한다 */
async function readCooldowns(): Promise<CooldownEntry[]> {
  return getCooldownList().catch(() => [])
}

export async function drawToday(today: string, mode: RouletteMode): Promise<TodayMissionRecord> {
  const now = new Date()
  const cooldowns = await readCooldowns()
  const mission = pickMission(availableMissions(cooldowns, now, mode))
  const record = recordFor(today, mission, mode)
  await saveMissionDraw(record, cooldownsAfterDraw(cooldowns, mission, now))
  return record
}

/** 룰렛을 돌리지 않고 백지 일기를 오늘의 미션으로 */
export async function selectFreeSpecialToday(today: string): Promise<TodayMissionRecord> {
  const mission = getMission(FREE_SPECIAL_ID)!
  const record = recordFor(today, mission, 'special')
  await saveMissionDraw(record, cooldownsAfterDraw(await readCooldowns(), mission, new Date()))
  return record
}

/** 오늘의 일상 미션을 특별한 날 양식으로 바꿀 수 있는지. 두 값 모두 오늘 날짜의 것이어야 한다. */
export function canSwitchToSpecial(record: TodayMissionRecord | null | undefined, entry: JournalEntry | null | undefined): boolean {
  const current = entry ?? record
  if (!current || entry?.status === 'completed' || isSpecialEntry(current)) return false
  return !record?.extraData?.switchedFromDaily && !entry?.extraData?.switchedFromDaily
}

/**
 * 하루 한 번, 일상 미션을 특별한 날 양식으로 바꾼다. 쓰던 글은 같은 트랜잭션에서 지운다.
 * 화면이 오래 열려 있었을 수 있어 저장된 상태로 조건을 다시 확인하고, 바꿀 수 없으면 null.
 */
export async function switchTodayToSpecial(today: string): Promise<TodayMissionRecord | null> {
  const [saved, entry, cooldowns] = await Promise.all([getTodayMission(), getJournal(today), readCooldowns()])
  const record = saved?.date === today ? saved : undefined
  if (!canSwitchToSpecial(record, entry)) return null
  const now = new Date()
  const currentId = (entry ?? record)!.missionId
  const mission = pickMission(availableMissions(cooldowns, now, 'special').filter((m) => m.id !== currentId))
  const next = recordFor(today, mission, 'special', { switchedFromDaily: true })
  await saveMissionDraw(next, cooldownsAfterDraw(cooldowns, mission, now), { deleteJournalId: entry?.id })
  return next
}
