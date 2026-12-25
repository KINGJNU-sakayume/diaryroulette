import { useState, useEffect, useCallback } from 'react'
import type { RouletteMode } from '../data/missions'
import { getTodayMission, type TodayMissionRecord } from '../db/indexedDB'
import { drawToday, selectFreeSpecialToday, switchTodayToSpecial } from '../lib/todayMission'
import { getEffectiveDateString } from '../lib/date'
import { APPLIED_EVENT } from '../integration/events'
import { requestLifeHubSync } from '../integration/lifehubStore'

// 예전 import 경로 호환
export { getLocalDateString, getEffectiveDateString } from '../lib/date'

export function useTodayMission() {
  const today = getEffectiveDateString()
  const [todayRecord, setTodayRecord] = useState<TodayMissionRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  // A mission chosen through Life Hub (or in another tab of this app) shows up without a restart.
  useEffect(() => {
    const again = () => setReload((n) => n + 1)
    window.addEventListener(APPLIED_EVENT, again)
    return () => window.removeEventListener(APPLIED_EVENT, again)
  }, [])

  useEffect(() => {
    let alive = true
    getTodayMission()
      .then((record) => {
        if (alive) setTodayRecord(record?.date === today ? record : null)
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [today, reload])

  const remember = useCallback((record: TodayMissionRecord) => {
    setTodayRecord(record)
    // Life Hub learns that today's mission is taken (a Claude card then shows it instead of drawing).
    requestLifeHubSync()
    return record
  }, [])

  const drawMission = useCallback(
    async (mode: RouletteMode = 'daily') => remember(await drawToday(today, mode)),
    [today, remember],
  )

  const selectFreeSpecial = useCallback(async () => remember(await selectFreeSpecialToday(today)), [today, remember])

  /** 하루 한 번만. 이미 바꿨거나 일기를 마쳤으면 null. */
  const switchToSpecial = useCallback(async () => {
    const record = await switchTodayToSpecial(today)
    return record && remember(record)
  }, [today, remember])

  return { today, todayRecord, loading, drawMission, selectFreeSpecial, switchToSpecial }
}
