/**
 * Progress towards the target of a set: one box per rep, as on a paper
 * score sheet. Above MAX_BOXES the boxes would be too thin to be seen from a
 * distance, so a plain bar is drawn instead.
 */
export const MAX_BOXES = 30

export function Tally({ value, target }: { value: number; target: number }) {
  return (
    <div className="tally" role="progressbar" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(value, target)}>
      {target <= MAX_BOXES ? (
        Array.from({ length: target }, (_, i) => <i key={i} className={i < value ? 'on' : undefined} />)
      ) : (
        <span className="progress">
          <i style={{ width: `${Math.min(100, (value / target) * 100)}%` }} />
        </span>
      )}
    </div>
  )
}
