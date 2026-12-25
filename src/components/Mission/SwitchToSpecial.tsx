import { useState } from 'react'
import Modal from '../shared/Modal'

interface SwitchToSpecialProps {
  label: string
  /** 바꾸면 지워질 글이 있는지 */
  hasDraft: boolean
  /** 실패하면 던진다. 성공하면 화면을 바꾸는 일은 부르는 쪽이 맡는다. */
  onSwitch: () => Promise<void>
}

/** 일상 미션을 특별한 날 양식으로 바꾸는 조용한 버튼과 확인 대화상자 */
export default function SwitchToSpecial({ label, hasDraft, onSwitch }: SwitchToSpecialProps) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const close = () => {
    if (!busy) setOpen(false)
  }

  const confirm = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await onSwitch()
      setOpen(false)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFailed(false)
          setOpen(true)
        }}
        className="text-balance rounded-lg px-2 py-1.5 text-sm text-ink-mid underline decoration-line underline-offset-4 transition-colors hover:text-special-strong"
      >
        {label}
      </button>
      <Modal
        open={open}
        onClose={close}
        size="sm"
        title="특별한 날 양식으로 바꿀까요?"
        footer={
          <>
            <button type="button" onClick={close} disabled={busy} className="btn-ghost flex-1 text-sm">
              그대로 쓰기
            </button>
            <button type="button" onClick={confirm} disabled={busy} className="btn-special flex-1 text-sm">
              {busy ? '바꾸는 중…' : hasDraft ? '지우고 바꾸기' : '바꾸기'}
            </button>
          </>
        }
      >
        <p className="text-[15px] leading-relaxed text-ink-mid">
          특별한 날 룰렛에서 새 양식을 뽑아요. 오늘 한 번만 바꿀 수 있고, 원래 미션으로 되돌릴 수 없어요.
        </p>
        {hasDraft && <p className="mt-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">지금까지 쓴 글은 지워져요.</p>}
        {failed && (
          <p role="alert" className="mt-3 text-sm text-danger">
            바꾸지 못했어요. 쓰던 글과 미션은 그대로예요.
          </p>
        )}
      </Modal>
    </>
  )
}
