import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IoChevronBack, IoChevronForward, IoSearch, IoWallet, IoCopy, IoCheckmarkCircle,
  IoCloseCircle, IoHourglass, IoEyeOutline, IoDocumentText, IoDownloadOutline,
  IoSend, IoLockClosed, IoChatbubbleEllipsesOutline, IoSaveOutline,
} from 'react-icons/io5'
import { adminAPI } from '../utils/api'
import { sortByLatest } from '../utils/sortByLatest'
import ToastNotification from '../components/shared/ToastNotification'
import { Skeleton } from '../components/admin/Skeleton'
import { DateRangeFilterBar } from '../components/admin/DateRangeFilter'

const FILTERS = [
  { key: 'all', label: 'All', color: 'var(--text-muted)' },
  { key: 'pending', label: 'Pending', color: '#F59E0B' },
  { key: 'approved', label: 'Approved', color: '#3B82F6' },
  { key: 'on_hold', label: 'On Hold', color: '#A78BFA' },
  { key: 'paid', label: 'Paid', color: '#10B981' },
  { key: 'rejected', label: 'Rejected', color: '#EF4444' },
  { key: 'cancelled', label: 'Cancelled', color: 'var(--text-muted)' },
]

const STATUS_BADGES = {
  pending: { label: 'Pending', bg: 'rgba(245,158,11,0.12)', color: '#F59E0B' },
  approved: { label: 'Approved', bg: 'rgba(59,130,246,0.12)', color: '#3B82F6' },
  paid: { label: 'Paid', bg: 'rgba(16,185,129,0.12)', color: '#10B981' },
  rejected: { label: 'Rejected', bg: 'rgba(239,68,68,0.12)', color: '#EF4444' },
  on_hold: { label: 'On Hold', bg: 'rgba(139,92,246,0.12)', color: '#A78BFA' },
  cancelled: { label: 'Cancelled', bg: 'rgba(107,114,128,0.12)', color: 'var(--text-muted)' },
}

const ACTION_CONFIG = {
  paid: { bg: '#10B981', label: 'Mark Payment Done', targetStatus: 'paid' },
  hold: { bg: '#F59E0B', label: 'Put On Hold', targetStatus: 'on_hold' },
  reject: { bg: '#EF4444', label: 'Reject Request', targetStatus: 'rejected' },
}

const CONFIRM_MESSAGES = {
  paid: 'Confirm you have completed this bank payment? The payout will be marked as Paid and the listener will be sent a notification.',
  hold: 'Put this payout request on hold? The listener will be notified.',
  reject: 'Reject this payout request? Your Message to Listener will be sent as the rejection reason.',
}

const STATUS_LABELS = {
  pending: 'Pending',
  approved: 'Approved',
  on_hold: 'On Hold',
  paid: 'Paid',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}

const EXPORT_HEADERS = [
  'Request ID', 'Listener Name', 'Customer Name', 'Mobile Number', 'Amount (₹)', 'TDS Rate (%)', 'TDS Amount (₹)', 'Net Amount (₹)',
  'Credit Timeline (Working Days)', 'Bank Name', 'Account Number', 'IFSC Code', 'PAN Number', 'Status',
  'Requested At', 'Processed At', 'Paid At', 'Transaction ID', 'Message to Listener', 'Internal Admin Notes',
]

const getTimelineText = (p) => {
  const min = Math.max(1, Number(p.creditDaysMin) || 7)
  const max = Math.max(min, Number(p.creditDaysMax) || 9)
  return min === max ? `${min} working day${min === 1 ? '' : 's'}` : `${min}–${max} working days`
}

const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

const formatCsvDate = (d) => {
  if (!d) return ''
  const date = new Date(d)
  if (isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatDate(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  let hours = d.getHours()
  const ampm = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12 || 12
  const minutes = String(d.getMinutes()).padStart(2, '0')
  return `${day}/${month}/${year}, ${hours}:${minutes} ${ampm}`
}

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function Payouts() {
  const navigate = useNavigate()
  const [payouts, setPayouts] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeFilter, setActiveFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' })
  const [selectedPayout, setSelectedPayout] = useState(null)
  const [transactionId, setTransactionId] = useState('')
  const [listenerMessage, setListenerMessage] = useState('')
  const [internalNotes, setInternalNotes] = useState('')
  const [updating, setUpdating] = useState(false)
  const [savingNotes, setSavingNotes] = useState(false)
  const [sendingMsg, setSendingMsg] = useState(false)
  const [confirmAction, setConfirmAction] = useState(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalPayouts, setTotalPayouts] = useState(0)
  const [counts, setCounts] = useState({})
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [revealSensitive, setRevealSensitive] = useState(false)
  const [exporting, setExporting] = useState(false)

  const maskSensitive = (value, keep = 4) => {
    if (!value) return '—'
    const str = String(value)
    if (str.length <= keep) return '•'.repeat(str.length)
    return '•'.repeat(Math.max(str.length - keep, 4)) + str.slice(-keep)
  }

  const showToast = useCallback((message, type = 'success') => {
    setToast({ visible: true, message, type })
  }, [])

  const dismissToast = useCallback(() => {
    setToast(prev => ({ ...prev, visible: false }))
  }, [])

  useEffect(() => {
    loadPayouts()
  }, [activeFilter, page, startDate, endDate, search])

  const loadPayouts = async () => {
    setLoading(true)
    try {
      const params = { page, limit: 20 }
      if (activeFilter !== 'all') params.status = activeFilter
      if (startDate) params.startDate = startDate
      if (endDate) params.endDate = endDate
      if (search) params.search = search

      const res = await adminAPI.getPayouts(params)
      const data = res.data || res
      const list = data.payouts || data || []
      setPayouts(sortByLatest(Array.isArray(list) ? list : [], ['createdAt', 'updatedAt']))
      setTotalPages(data.totalPages || 1)
      setTotalPayouts(data.total || 0)

      if (data.counts) {
        setCounts(data.counts)
      }
    } catch (e) {
      showToast(e.message || 'Failed to load payouts', 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleCopy = async (label, value) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(String(value))
      showToast(`${label} copied`)
    } catch {
      showToast(`Unable to copy ${label}`, 'error')
    }
  }

  const handlePresetPeriod = (days) => {
    if (days === 'all') {
      setStartDate('')
      setEndDate('')
      setPage(1)
      return
    }
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - days)
    setStartDate(start.toISOString().split('T')[0])
    setEndDate(end.toISOString().split('T')[0])
    setPage(1)
  }

  const handleClearFilters = () => {
    setStartDate('')
    setEndDate('')
    setSearch('')
    setPage(1)
  }

  const handleFilterChange = (filter) => {
    setActiveFilter(filter)
    setPage(1)
  }

  const handleExportCSV = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const params = {}
      if (activeFilter !== 'all') params.status = activeFilter
      if (startDate) params.startDate = startDate
      if (endDate) params.endDate = endDate
      if (search) params.search = search

      const res = await adminAPI.exportPayouts(params)
      const rows = res.data?.payouts || []
      if (!rows.length) {
        showToast('No payouts found for the current filters', 'error')
        return
      }

      const lines = [EXPORT_HEADERS.map(csvEscape).join(',')]
      rows.forEach(r => {
        lines.push([
          r.requestId,
          r.listenerName,
          r.customerName,
          r.listenerPhone || r.phone,
          r.amount,
          r.tdsRate,
          r.tdsAmount,
          r.netAmount,
          r.creditDaysMin && r.creditDaysMax ? `${r.creditDaysMin}-${r.creditDaysMax}` : '1-7',
          r.bankName,
          r.accountNumber,
          r.ifscCode,
          r.panNumber,
          STATUS_LABELS[r.status] || r.status,
          formatCsvDate(r.createdAt),
          formatCsvDate(r.processedAt),
          formatCsvDate(r.paidAt),
          r.transactionId,
          r.listenerMessage || '',
          r.internalNotes ?? r.adminNotes ?? '',
        ].map(csvEscape).join(','))
      })

      const csv = '\uFEFF' + lines.join('\n')
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `payouts-export-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      showToast(`Exported ${rows.length} payout request${rows.length === 1 ? '' : 's'}`)
    } catch (e) {
      console.error('Export failed:', e)
      showToast(e.message || 'Failed to export payouts', 'error')
    } finally {
      setExporting(false)
    }
  }

  const getFilterCount = (key) => {
    if (key === 'all') return totalPayouts
    return counts[key] ?? 0
  }

  const handleSelectPayout = (payout) => {
    setSelectedPayout(payout)
    setTransactionId(payout.transactionId || '')
    setListenerMessage(payout.listenerMessage || '')
    setInternalNotes(payout.internalNotes ?? payout.adminNotes ?? '')
    setConfirmAction(null)
    setRevealSensitive(false)
  }

  const handleCloseDetail = () => {
    setSelectedPayout(null)
    setConfirmAction(null)
  }

  const handleActionClick = (actionKey) => {
    if (actionKey === 'reject' && !listenerMessage.trim()) {
      showToast('Please enter a Message to Listener explaining the rejection reason', 'error')
      return
    }
    setConfirmAction(actionKey)
  }

  const syncUpdatedPayout = (updatedObj) => {
    setPayouts(prev => prev.map(p => (p._id === updatedObj._id ? { ...p, ...updatedObj } : p)))
    setSelectedPayout(prev => (prev && prev._id === updatedObj._id ? { ...prev, ...updatedObj } : prev))
  }

  const handleConfirmAction = async () => {
    if (!selectedPayout || !confirmAction) return
    const actionMeta = ACTION_CONFIG[confirmAction]
    if (!actionMeta) return

    setUpdating(true)
    try {
      const status = actionMeta.targetStatus
      const cleanMsg = listenerMessage.trim()
      if (status === 'rejected' && !cleanMsg) {
        showToast('Please enter a Message to Listener explaining the rejection reason', 'error')
        setUpdating(false)
        return
      }

      const payload = {
        status,
        transactionId: transactionId.trim(),
        listenerMessage: cleanMsg,
        internalNotes: internalNotes.trim(),
      }

      const res = await adminAPI.updatePayoutStatus(selectedPayout._id, payload)
      const saved = res?.data || {}

      syncUpdatedPayout({
        _id: selectedPayout._id,
        status: saved.status || status,
        transactionId: saved.transactionId ?? payload.transactionId,
        listenerMessage: saved.listenerMessage ?? payload.listenerMessage,
        internalNotes: saved.internalNotes ?? payload.internalNotes,
        paidAt: saved.paidAt || (status === 'paid' ? new Date().toISOString() : selectedPayout.paidAt),
        processedAt: saved.processedAt || new Date().toISOString(),
      })

      setConfirmAction(null)
      showToast(
        status === 'paid'
          ? 'Payment marked as Done & listener notified!'
          : `Payout updated to ${STATUS_LABELS[status] || status} & listener notified`
      )
      loadPayouts()
    } catch (e) {
      showToast(e.message || 'Failed to update payout status', 'error')
    } finally {
      setUpdating(false)
    }
  }

  const handleSaveInternalNotes = async () => {
    if (!selectedPayout || savingNotes) return
    setSavingNotes(true)
    try {
      const res = await adminAPI.updatePayoutNotes(selectedPayout._id, {
        internalNotes: internalNotes.trim(),
        transactionId: transactionId.trim(),
      })
      const saved = res?.data || {}
      syncUpdatedPayout({
        _id: selectedPayout._id,
        internalNotes: saved.internalNotes ?? internalNotes.trim(),
        transactionId: saved.transactionId ?? transactionId.trim(),
      })
      showToast('Admin-only notes saved')
    } catch (e) {
      showToast(e.message || 'Failed to save admin notes', 'error')
    } finally {
      setSavingNotes(false)
    }
  }

  const handleSendListenerMessage = async () => {
    if (!selectedPayout || sendingMsg) return
    const cleanMsg = listenerMessage.trim()
    if (cleanMsg.length < 2) {
      showToast('Please write a message before sending notification to listener', 'error')
      return
    }
    setSendingMsg(true)
    try {
      const res = await adminAPI.sendPayoutMessage(selectedPayout._id, cleanMsg)
      const saved = res?.data || {}
      syncUpdatedPayout({
        _id: selectedPayout._id,
        listenerMessage: saved.listenerMessage ?? cleanMsg,
      })
      showToast('Message notification sent to listener')
    } catch (e) {
      showToast(e.message || 'Failed to send notification', 'error')
    } finally {
      setSendingMsg(false)
    }
  }

  const getStatusBadge = (status) => {
    const badge = STATUS_BADGES[status] || STATUS_BADGES.pending
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        padding: '4px 10px', borderRadius: 8,
        backgroundColor: badge.bg, color: badge.color,
        fontSize: 11, fontWeight: 800,
      }}>
        {badge.label}
      </span>
    )
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'paid': return <IoCheckmarkCircle size={18} color="#10B981" />
      case 'approved': return <IoCheckmarkCircle size={18} color="#3B82F6" />
      case 'rejected':
      case 'cancelled': return <IoCloseCircle size={18} color="#EF4444" />
      case 'on_hold': return <IoHourglass size={18} color="#F59E0B" />
      default: return <IoWallet size={18} color="#F59E0B" />
    }
  }

  const renderSkeleton = () => (
    <div className="page-wrap" style={{ padding: 'var(--page-padding)', flex: 1, backgroundColor: 'var(--bg-primary)' }}>
      <Skeleton width={120} height={28} style={{ marginBottom: 24 }} />
      <Skeleton width="100%" height={44} borderRadius={12} style={{ marginBottom: 20 }} />
      {[1, 2, 3, 4].map(i => (
        <Skeleton key={i} width="100%" height={96} borderRadius={16} style={{ marginBottom: 12 }} />
      ))}
    </div>
  )

  const renderDetailOverlay = () => {
    if (!selectedPayout) return null
    const p = selectedPayout
    const isFinalState = ['paid', 'rejected', 'cancelled'].includes(p.status)
    const availableActions = []
    if (!isFinalState) {
      availableActions.push('paid')
      if (p.status !== 'on_hold') availableActions.push('hold')
      availableActions.push('reject')
    }

    const bankFields = [
      ['Customer Name', p.customerName || p.paymentDetails?.accountHolderName || p.listenerName, false],
      ['Bank Account No.', p.accountNumber || p.bankAccount, true],
      ['IFSC Code', p.ifscCode || p.bankIfscCode, true],
      ['Mobile Number', p.phone || p.listenerPhone, false],
    ]
    if (p.bankName) bankFields.push(['Bank Name', p.bankName, false])

    return (
      <div
        className="modal-overlay"
        onClick={handleCloseDetail}
        style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.78)', zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: 16, overflowY: 'auto',
        }}
      >
        <div
          className="modal-content payout-modal-box"
          onClick={e => e.stopPropagation()}
          style={{
            backgroundColor: 'var(--bg-secondary)', borderRadius: 18, border: '1px solid var(--border)',
            padding: 22, maxWidth: 740, width: '100%', maxHeight: '90vh',
            overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {getStatusIcon(p.status)}
              <h2 style={{ fontSize: 18, fontWeight: 900, color: '#fff', margin: 0 }}>Payout / Withdrawal Details</h2>
            </div>
            <button
              onClick={handleCloseDetail}
              style={{
                background: 'none', border: 'none', color: 'var(--text-muted)',
                cursor: 'pointer', padding: 4, display: 'flex',
              }}
            >
              <IoCloseCircle size={22} />
            </button>
          </div>

          {/* 2-Column Responsive Body */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 270px), 1fr))',
            gap: 16, marginBottom: 18,
          }}>
            {/* Column 1: Listener, Earnings Verification & Amount Breakdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                padding: 14, backgroundColor: 'var(--bg-tertiary)', borderRadius: 12,
                border: '1px solid var(--border)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: 22, flexShrink: 0,
                    border: '2px solid var(--accent)',
                    background: 'linear-gradient(135deg, #A855F7, #8B5CF6, #EC4899)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#fff', fontWeight: 800, fontSize: 15,
                  }}>
                    {p.listenerName ? p.listenerName.slice(0, 2).toUpperCase() : '?'}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <span style={{ color: '#fff', fontWeight: 800, fontSize: 14.5, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.listenerName}
                    </span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{p.listenerPhone || '—'}</span>
                  </div>
                </div>
                {getStatusBadge(p.status)}
              </div>

              {/* Earnings & Withdrawal Snapshot Card */}
              <div style={{
                padding: 14, borderRadius: 12,
                backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: 11, fontWeight: 600 }}>Withdrawal Amount Requested</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 10.5 }}>{formatDate(p.createdAt)}</span>
                </div>
                <div style={{ color: 'var(--accent)', fontWeight: 900, fontSize: 24, marginBottom: 10 }}>
                  {formatINR(p.amount)}
                </div>

                {(p.totalEarningsSnapshot > 0 || p.availableBalanceSnapshot > 0) && (
                  <div style={{
                    display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8,
                    padding: '8px 10px', borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.03)',
                    border: '1px solid var(--border)', marginBottom: 10,
                  }}>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>Total Earnings</div>
                      <div style={{ fontSize: 12.5, color: '#fff', fontWeight: 800 }}>{formatINR(p.totalEarningsSnapshot)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>Available Balance</div>
                      <div style={{ fontSize: 12.5, color: '#A78BFA', fontWeight: 800 }}>{formatINR(p.availableBalanceSnapshot)}</div>
                    </div>
                  </div>
                )}

                {(p.tdsAmount > 0 || p.netAmount > 0) && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>TDS Deduction ({p.tdsRate || 0}%)</span>
                      <span style={{ fontSize: 12.5, color: '#F87171', fontWeight: 700 }}>− {formatINR(p.tdsAmount)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 7, borderTop: '1px solid var(--border)' }}>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 700 }}>Net Payable to Customer</span>
                      <span style={{ fontSize: 15, color: '#34D399', fontWeight: 900 }}>{formatINR(p.netAmount || p.amount)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Working-Days Timeline */}
              <div style={{
                padding: '12px 14px', borderRadius: 12,
                backgroundColor: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.28)',
                display: 'flex', flexDirection: 'column', gap: 8,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>Payout Timeline</span>
                  <span style={{ fontSize: 12.5, color: '#60A5FA', fontWeight: 800 }}>{getTimelineText(p)}</span>
                </div>
                {p.paidAt && (
                  <div style={{ fontSize: 11, color: '#34D399', fontWeight: 700 }}>
                    Payment marked Done on {formatDate(p.paidAt)}
                  </div>
                )}
              </div>

              {/* Admin-Only Internal Notes (never visible to listener) */}
              <div style={{
                padding: 12, borderRadius: 12,
                backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: '#F3F4F6' }}>
                    <IoLockClosed size={13} color="#FBBF24" />
                    Admin-Only Internal Notes
                  </span>
                  <span style={{
                    fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
                    backgroundColor: 'rgba(251, 191, 36, 0.14)', color: '#FBBF24',
                  }}>
                    Hidden from Listener
                  </span>
                </div>
                <textarea
                  value={internalNotes}
                  onChange={e => setInternalNotes(e.target.value)}
                  placeholder="Private internal notes for admin reconciliation only..."
                  rows={2}
                  style={{
                    width: '100%', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)',
                    borderRadius: 8, color: '#fff', padding: '8px 10px', fontSize: 12.5,
                    outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 7 }}>
                  <button
                    type="button"
                    disabled={savingNotes}
                    onClick={handleSaveInternalNotes}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5,
                      padding: '6px 12px', borderRadius: 8, border: '1px solid var(--border)',
                      backgroundColor: 'var(--bg-secondary)', color: '#E5E7EB',
                      fontSize: 11.5, fontWeight: 700, cursor: savingNotes ? 'wait' : 'pointer',
                    }}
                  >
                    <IoSaveOutline size={13} />
                    {savingNotes ? 'Saving...' : 'Save Admin Notes & Ref'}
                  </button>
                </div>
              </div>
            </div>

            {/* Column 2: Whiteboard Bank Details, Listener Message & Admin-Only Notes */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Bank Details Card */}
              <div style={{
                backgroundColor: 'var(--bg-tertiary)', borderRadius: 12, border: '1px solid var(--border)',
                padding: 14,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h3 style={{ fontSize: 13.5, fontWeight: 800, color: '#fff', margin: 0 }}>Bank Account Details</h3>
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
                      backgroundColor: p.saveBankAccount ? 'rgba(52, 211, 153, 0.14)' : 'rgba(148, 163, 184, 0.14)',
                      color: p.saveBankAccount ? '#34D399' : '#94A3B8',
                    }}>
                      {p.saveBankAccount ? 'Saved by Listener' : 'One-Time'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevealSensitive(v => !v)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 5,
                      padding: '4px 9px', borderRadius: 7,
                      backgroundColor: revealSensitive ? 'rgba(168,85,247,0.16)' : 'var(--bg-secondary)',
                      border: '1px solid ' + (revealSensitive ? 'rgba(168,85,247,0.4)' : 'var(--border)'),
                      color: revealSensitive ? '#C084FC' : 'var(--text-secondary)',
                      fontSize: 11, fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    <IoEyeOutline size={13} />
                    {revealSensitive ? 'Hide' : 'Show Full'}
                  </button>
                </div>

                {bankFields.map(([label, val, shouldMask]) => (
                  <div key={label} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                    padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.04)',
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ color: 'var(--text-muted)', fontSize: 10.5, fontWeight: 600, display: 'block' }}>{label}</span>
                      <span style={{ color: '#fff', fontSize: 13, fontWeight: 700 }}>
                        {shouldMask && !revealSensitive ? maskSensitive(val) : (val || '—')}
                      </span>
                    </div>
                    {val && (
                      <button
                        type="button"
                        onClick={() => handleCopy(label, val)}
                        title={`Copy ${label}`}
                        style={{
                          background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                          borderRadius: 7, padding: '5px 8px', color: 'var(--text-secondary)',
                          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 600, flexShrink: 0,
                        }}
                      >
                        <IoCopy size={12} /> Copy
                      </button>
                    )}
                  </div>
                ))}

                {p.panNumber && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 }}>
                    <div>
                      <span style={{ color: 'var(--text-muted)', fontSize: 10.5, fontWeight: 600, display: 'block' }}>PAN Number (TDS)</span>
                      <span style={{ color: '#fff', fontSize: 13, fontWeight: 700 }}>
                        {revealSensitive ? p.panNumber : maskSensitive(p.panNumber, 4)}
                      </span>
                    </div>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      padding: '3px 8px', borderRadius: 6,
                      backgroundColor: 'rgba(239,68,68,0.12)', color: '#FCA5A5',
                      fontSize: 10, fontWeight: 700,
                    }}>
                      <IoDocumentText size={12} /> For TDS
                    </span>
                  </div>
                )}
              </div>

              {/* Transaction / UTR Reference */}
              <div>
                <label style={{ color: 'var(--text-secondary)', fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Transaction / UTR Reference ID
                </label>
                <input
                  value={transactionId}
                  onChange={e => setTransactionId(e.target.value)}
                  placeholder="Enter NEFT / IMPS / UTR reference ID..."
                  style={{
                    width: '100%', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
                    borderRadius: 10, color: '#fff', padding: '9px 12px', fontSize: 13,
                    outline: 'none', boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Optional Message to Listener (sent via notification & shown in app) */}
              <div style={{
                padding: 12, borderRadius: 12,
                backgroundColor: 'rgba(139, 92, 246, 0.06)', border: '1px solid rgba(139, 92, 246, 0.25)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: '#DDD6FE' }}>
                    <IoChatbubbleEllipsesOutline size={14} color="#C084FC" />
                    Message to Listener
                  </span>
                  <span style={{ fontSize: 10, color: '#C084FC', fontWeight: 600 }}>
                    Sent via Notification (Required if Rejecting)
                  </span>
                </div>
                <textarea
                  value={listenerMessage}
                  onChange={e => setListenerMessage(e.target.value)}
                  placeholder="Optional message regarding this payout (e.g., UTR ref, timeline, or reason)..."
                  rows={2}
                  style={{
                    width: '100%', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)',
                    borderRadius: 8, color: '#fff', padding: '8px 10px', fontSize: 12.5,
                    outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 7 }}>
                  <button
                    type="button"
                    disabled={sendingMsg || !listenerMessage.trim()}
                    onClick={handleSendListenerMessage}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5,
                      padding: '6px 12px', borderRadius: 8, border: '1px solid rgba(168, 85, 247, 0.4)',
                      backgroundColor: 'rgba(168, 85, 247, 0.16)', color: '#E9D5FF',
                      fontSize: 11.5, fontWeight: 700, cursor: sendingMsg || !listenerMessage.trim() ? 'not-allowed' : 'pointer',
                      opacity: sendingMsg || !listenerMessage.trim() ? 0.5 : 1,
                    }}
                  >
                    <IoSend size={12} />
                    {sendingMsg ? 'Sending...' : 'Send Notification Message'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {!confirmAction ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {availableActions.length > 0 && (
                <div className="payout-actions-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
                  {availableActions.map(key => {
                    const conf = ACTION_CONFIG[key]
                    return (
                      <button
                        key={key}
                        onClick={() => handleActionClick(key)}
                        disabled={updating}
                        style={{
                          padding: '11px 10px', borderRadius: 10, border: 'none',
                          cursor: 'pointer', backgroundColor: conf.bg,
                          color: '#fff', fontSize: 13, fontWeight: 800,
                          opacity: updating ? 0.6 : 1,
                        }}
                      >
                        {conf.label}
                      </button>
                    )
                  })}
                </div>
              )}
              <button
                onClick={handleCloseDetail}
                style={{
                  width: '100%', padding: '10px 0', borderRadius: 10,
                  border: '1px solid var(--border)', cursor: 'pointer',
                  background: 'var(--bg-tertiary)', color: 'var(--text-secondary)',
                  fontSize: 13, fontWeight: 600,
                }}
              >
                Close
              </button>
            </div>
          ) : (
            <div style={{
              padding: 14, borderRadius: 12, backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border)',
            }}>
              <p style={{ color: 'var(--text-primary)', fontSize: 13.5, fontWeight: 600, lineHeight: 1.5, margin: '0 0 8px' }}>
                {CONFIRM_MESSAGES[confirmAction]}
              </p>
              {listenerMessage.trim() && (
                <p style={{ color: '#DDD6FE', fontSize: 12, margin: '0 0 14px', padding: '8px 10px', borderRadius: 8, backgroundColor: 'rgba(139,92,246,0.12)' }}>
                  <strong>Message to send:</strong> &ldquo;{listenerMessage.trim()}&rdquo;
                </p>
              )}
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={() => setConfirmAction(null)}
                  disabled={updating}
                  style={{
                    flex: 1, padding: '11px 0', borderRadius: 10,
                    border: '1px solid var(--border)', cursor: 'pointer',
                    background: 'var(--bg-secondary)', color: 'var(--text-secondary)',
                    fontSize: 13.5, fontWeight: 600,
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmAction}
                  disabled={updating}
                  style={{
                    flex: 1, padding: '11px 0', borderRadius: 10, border: 'none',
                    cursor: 'pointer',
                    backgroundColor: ACTION_CONFIG[confirmAction]?.bg || 'var(--text-muted)',
                    color: '#fff', fontSize: 13.5, fontWeight: 800,
                    opacity: updating ? 0.6 : 1,
                  }}
                >
                  {updating ? 'Updating...' : `Confirm (${ACTION_CONFIG[confirmAction]?.label})`}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  if (loading && payouts.length === 0) {
    return renderSkeleton()
  }

  return (
    <div className="page-wrap" style={{ backgroundColor: 'var(--bg-primary)', minHeight: '100vh', paddingBottom: 40 }}>
      <div className="page-wrap-inner" style={{ padding: '16px 16px 0' }}>
        <div className="page-hdr-row" style={{ display: 'flex', alignItems: 'center', marginBottom: 24, gap: 10, flexWrap: 'wrap' }}>
          <button
            className="back-btn"
            onClick={() => navigate(-1)}
            style={{
              width: 36, height: 36, borderRadius: 10,
              backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: '#fff', flexShrink: 0,
            }}
          >
            <IoChevronBack size={20} />
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
            <div className="icon-box" style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'var(--accent-gradient)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <IoWallet size={18} color="#fff" />
            </div>
            <h1 className="page-header-title" style={{ fontSize: 'var(--header-font-size)', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.3px' }}>
              Payouts
            </h1>
            <div className="page-header-count" style={{
              padding: '2px 10px', borderRadius: 10,
              backgroundColor: 'var(--accent-mid)',
            }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent)' }}>{totalPayouts}</span>
            </div>
          </div>
          <button
            onClick={handleExportCSV}
            disabled={exporting}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '8px 14px', borderRadius: 10,
              backgroundColor: exporting ? 'var(--bg-tertiary)' : 'var(--accent-light)',
              border: '1px solid ' + (exporting ? 'var(--border)' : 'var(--accent)'),
              color: exporting ? 'var(--text-muted)' : 'var(--accent)',
              fontSize: 12.5, fontWeight: 700,
              cursor: exporting ? 'not-allowed' : 'pointer',
              marginLeft: 'auto', whiteSpace: 'nowrap', flexShrink: 0,
            }}
          >
            <IoDownloadOutline size={16} />
            {exporting ? 'Exporting...' : 'Export Excel'}
          </button>
        </div>

        <DateRangeFilterBar
          startDate={startDate}
          endDate={endDate}
          onStartChange={v => { setStartDate(v); setPage(1) }}
          onEndChange={v => { setEndDate(v); setPage(1) }}
          onPreset={handlePresetPeriod}
          onClear={handleClearFilters}
          showClear={!!(startDate || endDate || search)}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
          <div className="search-bar" style={{
            flex: 1, display: 'flex', alignItems: 'center', gap: 10,
            backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)', padding: '0 14px', height: 42,
          }}>
            <IoSearch size={18} color="var(--text-muted)" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by listener name or phone..."
              style={{
                flex: 1, background: 'none', border: 'none', color: '#fff',
                fontSize: 13.5, outline: 'none', height: '100%',
              }}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16, padding: 0 }}
              >
                &times;
              </button>
            )}
          </div>
        </div>

        <div className="filter-tabs tabs-scroll" style={{ display: 'flex', gap: 8, marginBottom: 20, overflowX: 'auto' }}>
          {FILTERS.map(filter => {
            const isActive = activeFilter === filter.key
            const count = getFilterCount(filter.key)
            return (
              <button
                key={filter.key}
                onClick={() => handleFilterChange(filter.key)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 16px', borderRadius: 20,
                  fontSize: 13, fontWeight: 700, cursor: 'pointer',
                  whiteSpace: 'nowrap', flexShrink: 0,
                  backgroundColor: isActive ? filter.color : 'var(--bg-tertiary)',
                  color: isActive ? '#fff' : 'var(--text-secondary)',
                  border: isActive ? 'none' : '1px solid var(--border)',
                }}
              >
                {filter.label}
                {count > 0 && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    minWidth: 18, height: 18, borderRadius: 9,
                    backgroundColor: isActive ? 'rgba(255,255,255,0.2)' : 'var(--accent-mid)',
                    color: isActive ? '#fff' : 'var(--accent)',
                    fontSize: 10, fontWeight: 800, padding: '0 4px',
                  }}>
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className="page-wrap-inner" style={{ padding: '0 16px' }}>
        {loading ? (
          [1, 2, 3, 4].map(i => (
            <Skeleton key={i} width="100%" height={96} borderRadius={16} style={{ marginBottom: 12 }} />
          ))
        ) : payouts.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '60px 20px' }}>
            <IoWallet size={48} color="var(--border)" />
            <p style={{ color: 'var(--text-muted)', fontSize: 15, marginTop: 12 }}>No payouts found</p>
          </div>
        ) : (
          payouts.map(payout => (
            <div
              className="payout-card list-item"
              key={payout._id}
              onClick={() => handleSelectPayout(payout)}
              style={{
                backgroundColor: 'var(--bg-secondary)', borderRadius: 'var(--radius-xl)', border: '1px solid var(--border)',
                padding: 14, marginBottom: 10, cursor: 'pointer', transition: 'border-color 0.2s',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8, gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 15, fontWeight: 800, color: '#fff' }}>
                      {payout.listenerName || 'Unknown'}
                    </span>
                    {getStatusBadge(payout.status)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                    {payout.customerName && payout.customerName !== payout.listenerName ? `A/C Holder: ${payout.customerName} · ` : ''}
                    {payout.listenerPhone || payout.phone || '—'}
                    {payout.ifscCode ? ` · ${payout.ifscCode}` : ''}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <span style={{ color: 'var(--accent)', fontWeight: 900, fontSize: 16 }}>
                    {formatINR(payout.amount)}
                  </span>
                  {payout.netAmount > 0 && (
                    <div style={{ color: '#34D399', fontSize: 11, fontWeight: 700, marginTop: 1 }}>
                      Net {formatINR(payout.netAmount)}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, color: 'var(--text-muted)', fontSize: 11, borderTop: '1px solid var(--border)', paddingTop: 8, marginTop: 4, flexWrap: 'wrap' }}>
                <span>{formatDate(payout.createdAt)}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                  <IoHourglass size={11} color="#60A5FA" />
                  <span style={{ color: '#60A5FA', fontWeight: 700 }}>{getTimelineText(payout)}</span>
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {totalPages > 1 && (
        <div className="pagination" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 24, paddingBottom: 20 }}>
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            style={{
              width: 36, height: 36, borderRadius: 10,
              backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: page === 1 ? 'not-allowed' : 'pointer',
              color: page === 1 ? '#3F3F46' : '#fff', opacity: page === 1 ? 0.5 : 1,
            }}
          >
            <IoChevronBack size={18} />
          </button>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            style={{
              width: 36, height: 36, borderRadius: 10,
              backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: page === totalPages ? 'not-allowed' : 'pointer',
              color: page === totalPages ? '#3F3F46' : '#fff', opacity: page === totalPages ? 0.5 : 1,
            }}
          >
            <IoChevronForward size={18} />
          </button>
        </div>
      )}

      {renderDetailOverlay()}

      <ToastNotification
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onDismiss={dismissToast}
      />
    </div>
  )
}
