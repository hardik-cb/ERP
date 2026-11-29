import { IconBack } from './Icons'

// Top of a sub-page: back arrow, title (and optional subtitle), actions on the right.
export default function PageHeader({ title, subtitle, onBack, children }) {
  return (
    <div className="page-header">
      {onBack && (
        <button type="button" className="icon-btn icon-btn-plain" aria-label="Back" onClick={onBack}>
          <IconBack size={22} />
        </button>
      )}
      <div className="page-header-title">
        <h1>{title}</h1>
        {subtitle && <span>{subtitle}</span>}
      </div>
      {children && <div className="page-header-actions">{children}</div>}
    </div>
  )
}
