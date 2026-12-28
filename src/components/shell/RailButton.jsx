import { m, useReducedMotion } from 'framer-motion'

export function RailButton({ icon: Icon, label, active = false, badge, children, ...props }) {
  const reduce = useReducedMotion()
  return (
    <m.button
      type="button"
      className="rail-button"
      aria-label={label}
      title={label}
      aria-current={active ? 'page' : undefined}
      whileTap={reduce ? undefined : { scale: 0.91 }}
      transition={{ type: 'spring', stiffness: 440, damping: 30 }}
      {...props}
    >
      {active && (
        <m.span
          className="rail-selection"
          aria-hidden="true"
          initial={reduce ? false : { scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 380, damping: 27 }}
        />
      )}
      <Icon aria-hidden="true" />
      {badge > 0 && (
        <b className="mobile-tab-badge" data-testid={label==='Notifications'?'activity-unread':label==='Rooms'?'room-unread':'lounge-mobile-unread'}>
          {badge > 99 ? '99+' : badge}
        </b>
      )}
      {children}
    </m.button>
  )
}
