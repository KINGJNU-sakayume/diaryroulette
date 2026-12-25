import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { missionsForMode } from '../data/missions'
import {
  clearAllData, getCooldownList, getJournal, getTodayMission, saveJournal, setTodayMission,
  type JournalEntry, type TodayMissionRecord,
} from '../db/indexedDB'
import { canSwitchToSpecial, drawToday, selectFreeSpecialToday, switchTodayToSpecial } from '../lib/todayMission'

const TODAY = '2026-11-02'
const daily: TodayMissionRecord = { key: 'todayMission', date: TODAY, missionId: 'view-2', extraData: { rouletteMode: 'daily' } }
const journal = (over: Partial<JournalEntry> = {}): JournalEntry => ({
  id: TODAY, missionId: 'view-2', type: 'text', content: '쓰던 글', status: 'draft',
  createdAt: '2026-11-02T01:00:00Z', completedAt: null, extraData: { rouletteMode: 'daily' }, ...over,
})

beforeEach(clearAllData)

describe('drawToday / selectFreeSpecialToday', () => {
  it('고른 룰렛에서 뽑아 모드와 휴식 기록을 함께 남긴다', async () => {
    const record = await drawToday(TODAY, 'special')
    expect(missionsForMode('special').some((m) => m.id === record.missionId)).toBe(true)
    expect(record.extraData?.rouletteMode).toBe('special')
    expect(await getTodayMission()).toEqual(record)
    expect((await getCooldownList()).map((e) => e.missionId)).toEqual(record.missionId === 'special-8' ? [] : [record.missionId])
    expect((await drawToday(TODAY, 'daily')).extraData?.rouletteMode).toBe('daily')
  })

  it('바로 자유롭게 쓰기는 백지 일기를 저장하고 쉬게 하지 않는다', async () => {
    const record = await selectFreeSpecialToday(TODAY)
    expect(record).toMatchObject({ missionId: 'special-8', extraData: { rouletteMode: 'special' } })
    expect(typeof record.extraData?.specialTouch).toBe('string')
    expect(await getCooldownList()).toEqual([])
  })
})

describe('switchTodayToSpecial', () => {
  it('새 미션으로 바꾸고 쓰던 글을 지운다. 두 번째는 거절한다', async () => {
    await setTodayMission(daily)
    await saveJournal(journal())
    const record = await switchTodayToSpecial(TODAY)
    expect(record?.extraData).toMatchObject({ rouletteMode: 'special', switchedFromDaily: true })
    expect(record?.missionId).not.toBe('view-2')
    expect(await getTodayMission()).toEqual(record)
    expect(await getJournal(TODAY)).toBeUndefined()
    expect(await switchTodayToSpecial(TODAY)).toBeNull()
    expect(await getTodayMission()).toEqual(record)
  })

  it('이미 마친 일기는 건드리지 않는다', async () => {
    await setTodayMission(daily)
    await saveJournal(journal({ status: 'completed' }))
    expect(await switchTodayToSpecial(TODAY)).toBeNull()
    expect((await getJournal(TODAY))?.content).toBe('쓰던 글')
    expect(await getTodayMission()).toEqual(daily)
  })

  it('저장에 실패하면 쓰던 글도 미션도 그대로 남는다', async () => {
    await setTodayMission(daily)
    await saveJournal(journal())
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      if (value?.key === 'cooldownList') throw new DOMException('test quota', 'QuotaExceededError')
      return put.call(this, value, key)
    }
    try {
      await expect(switchTodayToSpecial(TODAY)).rejects.toThrow()
    } finally {
      IDBObjectStore.prototype.put = put
    }
    expect((await getJournal(TODAY))?.content).toBe('쓰던 글')
    expect(await getTodayMission()).toEqual(daily)
  })
})

describe('canSwitchToSpecial', () => {
  it('오늘의 일상 미션이 있고 아직 마치지 않았을 때만', () => {
    expect(canSwitchToSpecial(undefined, undefined)).toBe(false)
    expect(canSwitchToSpecial(daily, undefined)).toBe(true)
    expect(canSwitchToSpecial(undefined, journal())).toBe(true)
    // 예전 버전이나 Life Hub에서 온 기록에는 rouletteMode가 없다
    expect(canSwitchToSpecial({ ...daily, extraData: undefined }, undefined)).toBe(true)
    expect(canSwitchToSpecial(daily, journal({ status: 'completed' }))).toBe(false)
    expect(canSwitchToSpecial({ ...daily, extraData: { rouletteMode: 'special' } }, undefined)).toBe(false)
    expect(canSwitchToSpecial({ ...daily, extraData: { switchedFromDaily: true } }, undefined)).toBe(false)
  })
})
