import { useState, useEffect, useCallback } from 'react'
import { missions, missionsForMode, type Mission, type RouletteMode } from '../data/missions'
import { APPLIED_EVENT } from '../integration/events'
import {
  getCooldownList,
  type CooldownEntry,
} from '../db/indexedDB'

/** 한 번 뽑힌 미션은 7일 동안 다시 나오지 않는다. */
export const COOLDOWN_DAYS = 7

function daysSince(iso: string, now: Date): number {
  return (now.getTime() - new Date(iso).getTime()) / 86_400_000
}

export function isCoolingDown(entry: CooldownEntry, now: Date = new Date()): boolean {
  return daysSince(entry.drawnAt, now) < COOLDOWN_DAYS
}

/**
 * 그 룰렛에서 뽑을 수 있는 미션 목록('all'은 두 룰렛 전체).
 * 모두 쉬는 중이면 풀 안에서 가장 오래전에 뽑힌 미션을 풀어 준다.
 */
export function availableMissions(
  cooldowns: CooldownEntry[],
  now: Date = new Date(),
  mode: RouletteMode | 'all' = 'daily',
): Mission[] {
  const pool = mode === 'all' ? missions : missionsForMode(mode)
  const drawnAt = new Map(cooldowns.filter((e) => isCoolingDown(e, now)).map((e) => [e.missionId, new Date(e.drawnAt).getTime()]))
  const available = pool.filter((m) => m.noCooldown || !drawnAt.has(m.id))
  if (available.length > 0) return available
  return [pool.reduce((a, b) => (drawnAt.get(b.id)! < drawnAt.get(a.id)! ? b : a))]
}

/** 미션을 뽑은 뒤의 휴식 목록. 기간이 끝난 기록은 이참에 정리해 목록이 계속 불어나지 않게 한다. */
export function cooldownsAfterDraw(cooldowns: CooldownEntry[], mission: Mission, now: Date): CooldownEntry[] {
  const rest = cooldowns.filter((e) => e.missionId !== mission.id && isCoolingDown(e, now))
  return mission.noCooldown ? rest : [...rest, { missionId: mission.id, drawnAt: now.toISOString() }]
}

export function useCooldown() {
  const [cooldownList, setCooldownList] = useState<CooldownEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const again = () => setReload((n) => n + 1)
    window.addEventListener(APPLIED_EVENT, again)
    return () => window.removeEventListener(APPLIED_EVENT, again)
  }, [])

  useEffect(() => {
    let alive = true
    getCooldownList()
      .then((list) => {
        if (alive) setCooldownList(list)
      })
      .catch(() => {
        // 휴식 목록은 안내용이라 읽지 못해도 화면은 보여 준다
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [reload])

  const getActiveCooldowns = useCallback((): Array<CooldownEntry & { daysLeft: number }> => {
    const now = new Date()
    return cooldownList
      .filter((e) => isCoolingDown(e, now))
      .map((e) => ({ ...e, daysLeft: Math.max(1, Math.ceil(COOLDOWN_DAYS - daysSince(e.drawnAt, now))) }))
  }, [cooldownList])

  return { loading, getActiveCooldowns }
}
