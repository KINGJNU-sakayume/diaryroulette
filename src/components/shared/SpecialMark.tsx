import { Star } from 'lucide-react'

/** 특별한 날 표식. 색만으로 구분하지 않도록 별 모양과 이름을 함께 둔다. */
export default function SpecialMark({ iconOnly = false }: { iconOnly?: boolean }) {
  if (iconOnly) {
    return <Star className="h-3.5 w-3.5 shrink-0 fill-current text-special" role="img" aria-label="특별한 날" />
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-special-soft px-2 py-0.5 text-xs font-medium text-special-strong">
      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
      특별한 날
    </span>
  )
}
