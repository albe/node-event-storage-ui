import { CircleAlert, CircleCheck, Lock } from 'lucide-react';

const ICONS = { success: CircleCheck, danger: CircleAlert, warning: Lock };

export default function Alert({ kind, children }) {
  const Icon = ICONS[kind];
  return (
    <div className={`alert alert--${kind}`} role="alert">
      <Icon size={18} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
