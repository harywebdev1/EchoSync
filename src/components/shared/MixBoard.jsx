import { ArrowUpRight } from 'lucide-react'

export function MixBoard({ label, children }) {
  return (
    <section className="mix-board" aria-label={label}>
      {children}
    </section>
  )
}
export function MixPanel({ tone, as: Tag = 'div', className = '', ...props }) {
  return <Tag className={['mix-panel', tone, className].filter(Boolean).join(' ')} {...props} />
}
export function Wave() {
  return (
    <span className="wave" aria-hidden="true">
      {[2, 4, 6, 3, 7, 10, 5, 4, 6, 9, 12, 8, 5, 3, 6, 9, 5, 4, 2].map((n, i) => (
        <i key={i} style={{ height: n * 7 + '%' }} />
      ))}
    </span>
  )
}
export function MixShortcut({ tone, title, icon: Icon, action, count, unit, ...props }) {
  const heading = (
    <strong>
      {title}
      <ArrowUpRight />
    </strong>
  )
  const footer = (
    <span className="panel-action">
      <Icon />
      {action}
    </span>
  )
  return (
    <MixPanel tone={tone} as="button" {...props}>
      {tone === 'spotlight' ? (
        <span className="spot-list">
          {heading}
          <span className="panel-action">
            <span>{action}</span>
            <Icon />
          </span>
        </span>
      ) : (
        <>
          {heading}
          {count != null && (
            <span className="mix-count">
              <b>{count}</b>
              {count === 1 ? unit.replace(/s$/, '') : unit}
            </span>
          )}
          {tone === 'super' ? (
            <Wave />
          ) : tone === 'station' ? (
            <span className="record" aria-hidden="true" />
          ) : (
            <Icon className="signal" aria-hidden="true" />
          )}
          {footer}
        </>
      )}
    </MixPanel>
  )
}
