export const PAYOUT_STATUS_CONFIG = {
  pending: { label: 'Pending', color: '#F59E0B', bg: 'rgba(245,158,11,0.12)', icon: 'time-outline' },
  approved: { label: 'Verified & Approved', color: '#3B82F6', bg: 'rgba(59,130,246,0.12)', icon: 'checkmark-circle-outline' },
  on_hold: { label: 'On Hold', color: '#A78BFA', bg: 'rgba(139,92,246,0.12)', icon: 'pause-circle-outline' },
  paid: { label: 'Paid (Done)', color: '#22C55E', bg: 'rgba(34,197,94,0.14)', icon: 'checkmark-done-circle-outline' },
  rejected: { label: 'Rejected', color: '#EF4444', bg: 'rgba(239,68,68,0.12)', icon: 'close-circle-outline' },
  cancelled: { label: 'Cancelled', color: '#6B7280', bg: 'rgba(107,114,128,0.12)', icon: 'ban-outline' },
};

export const formatINR = (n, forceDecimals = false) =>
  `₹ ${Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: forceDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;

export const maskAccountNumber = (val) => {
  if (!val) return '—';
  const s = String(val);
  if (s.length <= 4) return s;
  return `${'•'.repeat(Math.min(6, s.length - 4))}${s.slice(-4)}`;
};

export const formatCreditTimeline = (minDays = 7, maxDays = 9) => {
  const min = Math.max(1, Number(minDays) || 7);
  const max = Math.max(min, Number(maxDays) || 9);
  return min === max ? `${min} working day${min === 1 ? '' : 's'}` : `${min}–${max} working days`;
};

export const formatPayoutDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

export const formatTimeAgo = (dateStr) => {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export const getUpdateIconConfig = (status) => {
  switch (status) {
    case 'paid':
      return { icon: 'checkmark-done-circle', color: '#22C55E', bg: 'rgba(34,197,94,0.12)' };
    case 'approved':
      return { icon: 'checkmark-circle', color: '#3B82F6', bg: 'rgba(59,130,246,0.12)' };
    case 'rejected':
      return { icon: 'close-circle', color: '#EF4444', bg: 'rgba(239,68,68,0.12)' };
    case 'on_hold':
      return { icon: 'hourglass', color: '#F59E0B', bg: 'rgba(245,158,11,0.12)' };
    case 'cancelled':
      return { icon: 'ban', color: '#6B7280', bg: 'rgba(107,114,128,0.12)' };
    default:
      return { icon: 'paper-plane', color: '#A78BFA', bg: 'rgba(168,85,247,0.12)' };
  }
};

