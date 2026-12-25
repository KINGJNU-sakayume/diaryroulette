import type { Mission } from '../data/missions'
import { countChars, countEmoji } from './text'

/** 완료 버튼을 누를 수 없는 이유. 누를 수 있으면 null. */
export function completionBlocker(
  mission: Mission,
  state: { text: string; answers: string[]; canvasEmpty: boolean },
): string | null {
  switch (mission.editorType) {
    case 'trash':
      return null
    case 'canvas':
      return state.canvasEmpty ? '그림을 그려야 완료할 수 있어요' : null
    case 'prompts': {
      const fields = mission.prompts ?? []
      const left = fields.filter((f, i) => !f.optional && !state.answers[i]?.trim()).length
      if (left === 0) return null
      return fields.some((f) => f.optional) ? `꼭 채울 칸이 ${left}개 남았어요` : `빈 칸이 ${left}개 남았어요`
    }
    case 'emoji-only':
      return countEmoji(state.text) === 0 ? '이모지를 하나 이상 넣어 주세요' : null
    default: {
      if (!state.text.trim()) return '아직 쓴 내용이 없어요'
      const n = countChars(state.text)
      const { min, max } = mission.charLimit ?? {}
      if (min !== undefined && min === max && n !== min) return `정확히 ${min}자여야 해요 (지금 ${n}자)`
      if (min !== undefined && n < min) return `${(min - n).toLocaleString()}자 더 써야 완료할 수 있어요`
      if (max !== undefined && n > max) return `${n - max}자를 줄여야 완료할 수 있어요`
      return null
    }
  }
}
