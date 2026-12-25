import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { Mission, RouletteMode } from '../../data/missions'
import { CATEGORIES, CATEGORY_ORDER } from '../../data/categories'

const ROW = 56
const VISIBLE = 5
const CENTER = 2
const SPIN_MS = 2800
/** 한 번 돌 때 지나가는 평균 칸 수. 미션이 적은 룰렛은 더 여러 바퀴 돌려 속도감을 맞춘다. */
const TRAVEL_ROWS = 73.5

/** 같은 카테고리가 몰려 보이지 않게 카테고리를 번갈아 늘어놓는다 */
function interleave(list: Mission[]): Mission[] {
  const buckets = CATEGORY_ORDER.map((c) => list.filter((m) => m.category === c))
  const out: Mission[] = []
  for (let i = 0; out.length < list.length; i++) {
    for (const b of buckets) if (b[i]) out.push(b[i])
  }
  return out
}

/** 미션 풀 하나로 만든 룰렛 띠와 멈출 위치 */
function buildReel(pool: Mission[]) {
  const order = interleave(pool)
  const len = order.length
  // 대기 중에는 두 번째 회차 첫 칸을 가운데 두어 위아래가 비어 보이지 않게 한다. 결과 뒤로도 한 회차를 남긴다.
  const targetRepeat = 1 + Math.max(1, Math.round(TRAVEL_ROWS / len - 0.5))
  const yOf = (row: number) => (CENTER - row) * ROW
  return {
    order,
    drum: Array.from({ length: targetRepeat + 2 }, () => order).flat(),
    idleY: yOf(len),
    landingRow: (index: number) => targetRepeat * len + index,
    yOf,
  }
}

function easeOutQuart(t: number) {
  return 1 - Math.pow(1 - t, 4)
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

interface SlotMachinePickerProps {
  /** 돌릴 미션 목록. 같은 목록이면 같은 배열을 넘겨야 띠를 다시 만들지 않는다. */
  pool: Mission[]
  mode?: RouletteMode
  targetMissionId: string | null
  spinning: boolean
  onSpinComplete: () => void
}

export default function SlotMachinePicker({ pool, mode = 'daily', targetMissionId, spinning, onSpinComplete }: SlotMachinePickerProps) {
  const drumRef = useRef<HTMLDivElement>(null)
  const onCompleteRef = useRef(onSpinComplete)
  useEffect(() => {
    onCompleteRef.current = onSpinComplete
  }, [onSpinComplete])

  const reel = useMemo(() => buildReel(pool), [pool])
  const { order, drum, idleY, landingRow, yOf } = reel
  const targetIndex = targetMissionId ? order.findIndex((m) => m.id === targetMissionId) : -1
  const landedIndex = !spinning && targetIndex >= 0 ? landingRow(targetIndex) : -1
  const restingY = landedIndex >= 0 ? yOf(landedIndex) : idleY

  // 회전은 DOM을 직접 움직이므로, 멈춰 있을 때 풀이 바뀌면 위치도 직접 맞춘다
  useLayoutEffect(() => {
    if (!spinning && drumRef.current) drumRef.current.style.transform = `translateY(${restingY}px)`
  }, [spinning, restingY])

  useEffect(() => {
    if (!spinning || targetIndex < 0) return
    const el = drumRef.current
    const { idleY, landingRow, yOf } = reel
    const endY = yOf(landingRow(targetIndex))
    if (!el || prefersReducedMotion()) {
      onCompleteRef.current()
      return
    }

    let raf = 0
    let start: number | null = null
    const frame = (ts: number) => {
      if (start === null) start = ts
      const t = Math.min((ts - start) / SPIN_MS, 1)
      el.style.transform = `translateY(${idleY + (endY - idleY) * easeOutQuart(t)}px)`
      if (t < 1) raf = requestAnimationFrame(frame)
      else onCompleteRef.current()
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [spinning, targetIndex, reel])

  return (
    <div
      className="relative w-full max-w-[360px] overflow-hidden rounded-2xl border border-line bg-surface"
      style={{ height: ROW * VISIBLE }}
      aria-hidden="true"
    >
      {targetIndex < 0 && !spinning && (
        <div
          className="absolute inset-x-3 z-10 flex items-center justify-center rounded-xl bg-surface text-sm text-muted"
          style={{ top: CENTER * ROW + 4, height: ROW - 8 }}
        >
          어떤 미션이 나올까요?
        </div>
      )}
      {/* 가운데 결과 칸 표시 */}
      <div
        className={`pointer-events-none absolute inset-x-3 z-10 rounded-xl border-2 ${mode === 'special' ? 'border-special' : 'border-accent'}`}
        style={{ top: CENTER * ROW + 4, height: ROW - 8 }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-20"
        style={{ height: ROW * 1.6, background: 'linear-gradient(var(--color-surface), transparent)' }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20"
        style={{ height: ROW * 1.6, background: 'linear-gradient(transparent, var(--color-surface))' }}
      />

      <div ref={drumRef} style={{ transform: `translateY(${restingY}px)`, willChange: 'transform' }}>
        {drum.map((mission, i) => {
          const landed = i === landedIndex
          const meta = CATEGORIES[mission.category]
          return (
            <div key={i} className="flex items-center gap-3 px-6" style={{ height: ROW }}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: meta.color }} />
              <span
                className={`min-w-0 flex-1 truncate ${
                  landed ? 'font-serif text-base font-bold text-ink' : 'text-[15px] text-muted'
                }`}
              >
                {mission.title}
              </span>
              {landed && <span className="shrink-0 text-xs text-muted">{meta.label}</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
