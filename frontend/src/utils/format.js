export function formatCurrency(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';
}

export function getDashboardPath(role) {
  if (role === 'admin') return '/dashboard/admin';
  if (role === 'client') return '/dashboard/client';
  return '/dashboard/freelancer';
}

export function getApiErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (!err) return fallback;
  if (err.response?.data?.error?.message) return err.response.data.error.message;
  if (err.response?.data?.message) return err.response.data.message;
  if (err.code === 'ERR_NETWORK') {
    return 'Cannot reach the backend server. Confirm Phase 1 SQLite API is running at the configured URL.';
  }
  return err.message || fallback;
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const STATUS_STYLES = {
  open: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  in_progress: 'bg-sky-50 text-sky-700 ring-sky-200',
  active: 'bg-sky-50 text-sky-700 ring-sky-200',
  completed: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  accepted: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  submitted: 'bg-violet-50 text-violet-700 ring-violet-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
  withdrawn: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export const STATUS_LABELS = {
  open: 'Open',
  in_progress: 'In Progress',
  active: 'Active',
  completed: 'Completed',
  approved: 'Approved',
  accepted: 'Accepted',
  pending: 'Pending',
  submitted: 'Submitted',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  withdrawn: 'Withdrawn',
};
