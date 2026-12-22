import { Link } from 'react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';

function PageButton({ target, children }) {
  if (typeof target === 'string') {
    return (
      <Link to={target} className="btn btn--sm" preventScrollReset>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className="btn btn--sm" disabled={!target} onClick={target || undefined}>
      {children}
    </button>
  );
}

/**
 * Previous/next buttons. Each target is either a link, a click handler, or empty if there is no such page.
 */
export default function Pager({ prev, next, children }) {
  return (
    <div className="card__foot">
      <span>{children}</span>
      <div className="row">
        <PageButton target={prev}>
          <ChevronLeft size={15} aria-hidden="true" /> Previous
        </PageButton>
        <PageButton target={next}>
          Next <ChevronRight size={15} aria-hidden="true" />
        </PageButton>
      </div>
    </div>
  );
}
