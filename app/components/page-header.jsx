import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';

export default function PageHeader({ title, parent, children, actions }) {
  return (
    <header className="page-header">
      <div className="page-header__text">
        {parent && (
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to={parent.to}>{parent.label}</Link>
            <ChevronRight size={14} aria-hidden="true" />
          </nav>
        )}
        <h1>{title}</h1>
        {children && <div className="page-header__sub">{children}</div>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
}
