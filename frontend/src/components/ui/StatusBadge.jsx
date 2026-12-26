import { STATUS_LABELS, STATUS_STYLES } from '../../utils/format';

export default function StatusBadge({ status }) {
  const key = String(status || '').toLowerCase();
  const style = STATUS_STYLES[key] || 'bg-slate-100 text-slate-700 ring-slate-200';
  const label = STATUS_LABELS[key] || status || 'Unknown';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${style}`}
    >
      {label}
    </span>
  );
}
