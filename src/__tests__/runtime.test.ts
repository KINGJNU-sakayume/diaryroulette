import { describe, it, expect } from 'vitest'
import { getLocalDateString } from '../hooks/useTodayMission'
import { validateExportData } from '../utils/importData'
import { missions, getMission, isSpecialEntry, missionsForMode, type Mission } from '../data/missions'
import { CATEGORIES, CATEGORY_ORDER } from '../data/categories'
import { availableMissions, cooldownsAfterDraw } from '../hooks/useCooldown'
import { completionBlocker } from '../lib/completion'
import { specialTouches } from '../data/specialTouches'
import { drawExtraData } from '../lib/draw'
import { DRAWABLE_VOWELS } from '../lib/hangul'
import type { ExportData } from '../utils/exportData'

// ─── getLocalDateString ───────────────────────────────────────────────────────

describe('getLocalDateString', () => {
  it('returns a string', () => {
    expect(typeof getLocalDateString()).toBe('string')
  })

  it('returns a string of length 10', () => {
    expect(getLocalDateString()).toHaveLength(10)
  })

  it('matches YYYY-MM-DD format', () => {
    expect(/^\d{4}-\d{2}-\d{2}$/.test(getLocalDateString())).toBe(true)
  })

  it('year part is a plausible calendar year (>= 2020)', () => {
    const year = parseInt(getLocalDateString().split('-')[0], 10)
    expect(year).toBeGreaterThanOrEqual(2020)
  })

  it('month part is between 1 and 12', () => {
    const month = parseInt(getLocalDateString().split('-')[1], 10)
    expect(month).toBeGreaterThanOrEqual(1)
    expect(month).toBeLessThanOrEqual(12)
  })

  it('day part is between 1 and 31', () => {
    const day = parseInt(getLocalDateString().split('-')[2], 10)
    expect(day).toBeGreaterThanOrEqual(1)
    expect(day).toBeLessThanOrEqual(31)
  })
})

// ─── validateExportData ───────────────────────────────────────────────────────

const minimalValid: ExportData = {
  exportedAt: '2026-04-05T00:00:00.000Z',
  version: '1.0',
  missions: { todayMission: null, cooldownList: [] },
  journals: [],
}

describe('validateExportData — invalid inputs', () => {
  it('returns invalid for null input', () => {
    expect(validateExportData(null).valid).toBe(false)
  })

  it('returns invalid for undefined input', () => {
    expect(validateExportData(undefined).valid).toBe(false)
  })

  it('returns invalid for a string', () => {
    expect(validateExportData('hello').valid).toBe(false)
  })

  it('returns invalid for a number', () => {
    expect(validateExportData(42).valid).toBe(false)
  })

  it('returns invalid for an empty object', () => {
    expect(validateExportData({}).valid).toBe(false)
  })

  it('returns invalid when version is missing', () => {
    expect(validateExportData({ journals: [], missions: {} }).valid).toBe(false)
  })

  it('returns invalid when journals is missing', () => {
    expect(validateExportData({ version: '1.0', missions: {} }).valid).toBe(false)
  })

  it('returns invalid when missions is missing', () => {
    expect(validateExportData({ version: '1.0', journals: [] }).valid).toBe(false)
  })

  it('returns invalid when journals is not an array', () => {
    expect(validateExportData({ version: '1.0', journals: 'not-array', missions: {} }).valid).toBe(false)
  })
})

describe('validateExportData — valid inputs', () => {
  it('returns valid for a minimal well-formed object', () => {
    expect(validateExportData(minimalValid).valid).toBe(true)
  })

  it('returns valid and data deeply equals the input object', () => {
    const result = validateExportData(minimalValid)
    expect(result.data).toEqual(minimalValid)
  })

  it('returns no warning for version 1.0', () => {
    const result = validateExportData(minimalValid)
    expect(result.warning).toBeUndefined()
  })

  it('returns a warning string for an unknown version', () => {
    const result = validateExportData({ ...minimalValid, version: '2.0' })
    expect(result.valid).toBe(true)
    expect(typeof result.warning).toBe('string')
  })

  it('warning message contains the unknown version number', () => {
    const result = validateExportData({ ...minimalValid, version: '2.0' })
    expect(result.warning).toContain('2.0')
  })
})

// ─── validateExportData — 항목 단위 검증 ─────────────────────────────────────

describe('validateExportData — entries', () => {
  const journal = {
    id: '2026-09-01',
    missionId: 'form-1',
    type: 'text',
    content: '【첫 번째】\n버스가 바로 왔다.',
    status: 'completed',
    createdAt: '2026-09-01T10:00:00.000Z',
    completedAt: '2026-09-01T10:10:00.000Z',
    extraData: { answers: [{ label: '첫 번째', value: '버스가 바로 왔다.' }] },
  }

  it('양식 일기(extraData.answers)를 그대로 받아들인다', () => {
    const result = validateExportData({ ...minimalValid, journals: [journal] })
    expect(result.data?.journals).toHaveLength(1)
    expect(result.warning).toBeUndefined()
  })

  it('특별한 날 기록과 오늘의 미션(rouletteMode)이 백업에서 그대로 돌아온다', () => {
    const extraData = { specialTouch: '첫 줄에 오늘의 제목 붙이기', rouletteMode: 'special', switchedFromDaily: true }
    const input: ExportData = {
      ...minimalValid,
      missions: { todayMission: { key: 'todayMission', date: '2026-09-01', missionId: 'special-8', extraData }, cooldownList: [] },
      journals: [{ ...journal, missionId: 'special-8', type: 'text', status: 'completed', extraData }],
    }
    const result = validateExportData(JSON.parse(JSON.stringify(input)))
    expect(result.warning).toBeUndefined()
    expect(result.data).toEqual(input)
  })

  it('알 수 없는 미션·잘못된 날짜·위험한 이미지 주소는 빼고 경고한다', () => {
    const result = validateExportData({
      ...minimalValid,
      journals: [
        journal,
        { ...journal, id: '2026-09-02', missionId: 'nope-1' },
        { ...journal, id: '2026-02-30' },
        { ...journal, id: '2026-09-03', missionId: 'visual-1', type: 'canvas', content: 'javascript:alert(1)' },
      ],
    })
    expect(result.data?.journals.map((j) => j.id)).toEqual(['2026-09-01'])
    expect(result.warning).toContain('3건')
  })
})

// ─── missions ───────────────────────────────────────────────────────────────

describe('missions — shape', () => {
  it('미션 id가 겹치지 않는다', () => {
    expect(new Set(missions.map((m) => m.id)).size).toBe(missions.length)
  })

  it('예전 버전에서 저장된 미션 id가 모두 남아 있다 (기록이 끊기지 않도록)', () => {
    const legacyIds = [
      ...Array.from({ length: 9 }, (_, i) => `lang-${i + 1}`),
      ...Array.from({ length: 7 }, (_, i) => `view-${i + 1}`),
      ...Array.from({ length: 8 }, (_, i) => `time-${i + 1}`),
      ...Array.from({ length: 8 }, (_, i) => `visual-${i + 1}`),
      ...Array.from({ length: 10 }, (_, i) => `creative-${i + 1}`),
    ]
    expect(legacyIds.filter((id) => !getMission(id))).toEqual([])
  })

  it('모든 카테고리에 미션이 하나 이상 있다', () => {
    for (const cat of CATEGORY_ORDER) {
      expect(missions.some((m) => m.category === cat)).toBe(true)
    }
  })

  it('id 접두어는 알려진 것만 쓴다', () => {
    expect(missions.every((m) => /^(lang|view|time|visual|creative|form|special)-\d+$/.test(m.id))).toBe(true)
  })

  it('제목과 설명이 비어 있지 않다', () => {
    expect(missions.every((m) => m.title.trim() && m.description.trim())).toBe(true)
  })
})

describe('missions — 작성 방식별 설정', () => {
  it('타이머 미션은 양의 정수 초를 가진다', () => {
    const timed = missions.filter((m) => m.editorType === 'timed-text')
    expect(timed.length).toBeGreaterThan(0)
    expect(timed.every((m) => Number.isInteger(m.timerSeconds) && (m.timerSeconds ?? 0) > 0)).toBe(true)
  })

  it('타이머가 있는 미션은 타이머 방식이다', () => {
    expect(missions.filter((m) => m.timerSeconds).every((m) => m.editorType === 'timed-text')).toBe(true)
  })

  it('글자 수 제한은 min <= max 이다', () => {
    for (const m of missions.filter((x) => x.charLimit)) {
      const { min, max } = m.charLimit!
      if (min !== undefined) expect(min).toBeGreaterThan(0)
      if (max !== undefined) expect(max).toBeGreaterThan(0)
      if (min !== undefined && max !== undefined) expect(min).toBeLessThanOrEqual(max)
    }
  })

  it('그리기 미션은 캔버스 모드를, 양식 미션은 칸 목록을 가진다', () => {
    for (const m of missions) {
      if (m.editorType === 'canvas') expect(m.canvasMode).toBeDefined()
      if (m.editorType === 'prompts') expect(m.prompts?.length).toBeGreaterThan(0)
      if (m.canvasMode) expect(m.editorType).toBe('canvas')
      if (m.prompts) expect(m.editorType).toBe('prompts')
    }
  })

  it('양식 미션의 칸 이름은 한 미션 안에서 겹치지 않는다', () => {
    for (const m of missions.filter((x) => x.prompts)) {
      const labels = m.prompts!.map((p) => p.label)
      expect(new Set(labels).size).toBe(labels.length)
    }
  })

  it('접두어 검사 미션은 접두어를 가진다', () => {
    for (const m of missions.filter((x) => x.check === 'sentence-prefix')) {
      expect(m.sentencePrefix).toBeTruthy()
    }
  })

  it('time-1은 지우기 금지, creative-8은 파쇄 방식이다', () => {
    expect(getMission('time-1')?.noDelete).toBe(true)
    expect(getMission('creative-8')?.editorType).toBe('trash')
  })
})

describe('drawExtraData', () => {
  it('모음 미션은 기본 모음 중에서 뽑는다', () => {
    for (let i = 0; i < 20; i++) {
      const banned = drawExtraData(getMission('lang-3')!)?.bannedVowel
      const allowed = drawExtraData(getMission('lang-4')!)?.allowedVowel
      expect(DRAWABLE_VOWELS).toContain(banned)
      expect(DRAWABLE_VOWELS).toContain(allowed)
    }
  })

  it('영감 카드 미션은 문장을 하나 뽑는다', () => {
    expect(typeof drawExtraData(getMission('creative-1')!)?.inspirationCard).toBe('string')
  })

  it('추첨이 없는 미션은 undefined', () => {
    expect(drawExtraData(getMission('view-1')!)).toBeUndefined()
  })
})

describe('availableMissions', () => {
  const now = new Date('2026-09-28T12:00:00')

  it('7일 안에 뽑힌 미션은 빠진다', () => {
    const list = availableMissions([{ missionId: 'lang-1', drawnAt: '2026-09-25T12:00:00' }], now)
    expect(list.some((m) => m.id === 'lang-1')).toBe(false)
    expect(list).toHaveLength(missionsForMode('daily').length - 1)
  })

  it('7일이 지나면 다시 나온다', () => {
    const list = availableMissions([{ missionId: 'lang-1', drawnAt: '2026-09-20T12:00:00' }], now)
    expect(list.some((m) => m.id === 'lang-1')).toBe(true)
  })

  /** 뒤에 있는 미션일수록 오래전에 뽑힌 것으로 만든다 */
  const allResting = missions.map((m, i) => ({ missionId: m.id, drawnAt: new Date(now.getTime() - (i + 1) * 60_000).toISOString() }))

  it('전부 쉬는 중이면 그 풀에서 가장 오래된 미션 하나를 풀어 준다', () => {
    const daily = missionsForMode('daily')
    expect(availableMissions(allResting, now).map((m) => m.id)).toEqual([daily[daily.length - 1].id])
  })

  it('모드마다 자기 풀에서만 뽑고, all은 전체를 본다', () => {
    expect(availableMissions([], now)).toEqual(missionsForMode('daily'))
    expect(availableMissions([], now, 'special')).toEqual(missionsForMode('special'))
    expect(availableMissions([], now, 'all')).toEqual(missions)
  })

  it('함께 쓰는 미션은 어느 룰렛에서 뽑혔든 양쪽에서 쉰다', () => {
    const rest = [{ missionId: 'view-2', drawnAt: '2026-09-27T12:00:00' }]
    for (const mode of ['daily', 'special'] as const) {
      expect(availableMissions(rest, now, mode).some((m) => m.id === 'view-2')).toBe(false)
    }
  })

  it('noCooldown 미션은 기록이 있어도 늘 뽑을 수 있다', () => {
    expect(availableMissions(allResting, now, 'special').map((m) => m.id)).toEqual(['special-8'])
  })
})

describe('cooldownsAfterDraw', () => {
  const now = new Date('2026-09-28T12:00:00')
  const old = { missionId: 'lang-1', drawnAt: '2026-09-01T12:00:00' }
  const recent = { missionId: 'lang-2', drawnAt: '2026-09-27T12:00:00' }

  it('지난 기록은 정리하고 새 미션을 더한다', () => {
    expect(cooldownsAfterDraw([old, recent], getMission('view-1')!, now)).toEqual([recent, { missionId: 'view-1', drawnAt: now.toISOString() }])
  })

  it('noCooldown 미션은 더하지 않는다', () => {
    expect(cooldownsAfterDraw([old, recent], getMission('special-8')!, now)).toEqual([recent])
  })
})

describe('두 룰렛의 미션 풀', () => {
  it('일상 49종, 특별한 날 10종(전용 8 + 함께 2)', () => {
    expect(missionsForMode('daily')).toHaveLength(49)
    expect(missionsForMode('special')).toHaveLength(10)
    const both = missionsForMode('special').filter((m) => m.pools!.includes('daily'))
    expect(both.map((m) => m.id).sort()).toEqual(['view-2', 'view-7'])
  })

  it('특별한 날 미션에는 덜 쓰게 만드는 제약(낱말 금지·글자 수·타이머)이 없다', () => {
    for (const m of missionsForMode('special')) {
      expect([undefined, 'one-sentence', 'time-prefix']).toContain(m.check)
      expect([m.id, m.charLimit, m.timerSeconds, m.noDelete, m.blackout]).toEqual([m.id, ...Array(4).fill(undefined)])
    }
  })

  it('특별한 날 양식에는 하루를 길게 쓸 수 있는 필수 칸이 있다', () => {
    for (const m of missionsForMode('special').filter((x) => x.prompts)) {
      expect(m.prompts!.some((p) => !p.short && !p.optional)).toBe(true)
    }
  })

  it('isSpecialEntry: 뽑은 룰렛 또는 전용 미션으로 판단한다', () => {
    expect(isSpecialEntry({ missionId: 'view-2' })).toBe(false)
    expect(isSpecialEntry({ missionId: 'view-2', extraData: { rouletteMode: 'daily' } })).toBe(false)
    expect(isSpecialEntry({ missionId: 'view-2', extraData: { rouletteMode: 'special' } })).toBe(true)
    expect(isSpecialEntry({ missionId: 'special-1' })).toBe(true)
    expect(isSpecialEntry({ missionId: 'no-such' })).toBe(false)
  })

  it('백지 일기는 곁들임을 하나 뽑는다', () => {
    expect(new Set(specialTouches).size).toBe(18)
    expect(specialTouches).toContain(drawExtraData(getMission('special-8')!)?.specialTouch)
  })
})

describe('completionBlocker — 양식', () => {
  const withOptional: Mission = {
    ...getMission('form-1')!,
    prompts: [{ label: '제목', short: true }, { label: '하나' }, { label: '둘' }, { label: '덧붙임', optional: true }],
  }
  const state = (answers: string[]) => ({ text: '', answers, canvasEmpty: true })

  it('선택 칸은 비어 있어도 완료할 수 있다', () => {
    expect(completionBlocker(withOptional, state(['제목', '겉', '속', '']))).toBeNull()
  })

  it('필수 칸이 비면 필수 칸만 세어 알려 준다', () => {
    expect(completionBlocker(withOptional, state(['제목', ' ', '', '']))).toContain('2개')
    expect(completionBlocker(withOptional, state(['', '', '', '히든']))).toContain('3개')
  })

  it('기존 양식은 모든 칸이 필수다', () => {
    expect(completionBlocker(getMission('form-1')!, state(['a', 'b', '']))).toContain('1개')
  })
})

// ─── categories ───────────────────────────────────────────────────────────────

const HEX_RE = /^#[0-9a-f]{6}$/i

describe('CATEGORIES', () => {
  it('순서 목록과 정의가 일치한다', () => {
    expect(Object.keys(CATEGORIES).sort()).toEqual([...CATEGORY_ORDER].sort())
  })

  it('색상 값이 올바른 hex다', () => {
    for (const cat of CATEGORY_ORDER) {
      const c = CATEGORIES[cat]
      expect(HEX_RE.test(c.color)).toBe(true)
    }
  })

  it('이름과 소개가 비어 있지 않다', () => {
    expect(CATEGORY_ORDER.every((c) => CATEGORIES[c].label && CATEGORIES[c].blurb)).toBe(true)
  })
})
