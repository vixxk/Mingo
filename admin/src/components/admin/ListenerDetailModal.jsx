import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IoClose, IoChatbubble, IoTrashOutline, IoBan,
  IoCheckmarkCircle, IoAlertCircle, IoPersonOutline,
  IoGlobeOutline, IoWalletOutline, IoCalendarOutline,
  IoTimeOutline, IoStar, IoShieldCheckmark, IoMic,
  IoPlay, IoPause, IoEllipsisVertical, IoDownload,
  IoDocumentText, IoCloudUploadOutline, IoFolderOpenOutline,
  IoCashOutline, IoArrowForward, IoEyeOutline, IoOpenOutline,
  IoImageOutline, IoCreateOutline,
} from 'react-icons/io5'
import { adminAPI } from '../../utils/api'
import { decodeAmrUrlToWavBlobUrl } from '../../utils/audioDecoder'
import ToastNotification from '../shared/ToastNotification'
import BlockedListModal from './BlockedListModal'
import OtpOverrideCard from './OtpOverrideCard'
import BalanceEditModal from './BalanceEditModal'

const PAYOUT_STATUS = {
  pending: { label: 'Pending', color: '#F59E0B', bg: 'rgba(245,158,11,0.12)' },
  approved: { label: 'Approved', color: '#3B82F6', bg: 'rgba(59,130,246,0.12)' },
  on_hold: { label: 'On Hold', color: '#A78BFA', bg: 'rgba(139,92,246,0.12)' },
  paid: { label: 'Paid', color: '#10B981', bg: 'rgba(16,185,129,0.12)' },
  rejected: { label: 'Rejected', color: '#EF4444', bg: 'rgba(239,68,68,0.12)' },
  cancelled: { label: 'Cancelled', color: '#6B7280', bg: 'rgba(107,114,128,0.12)' },
}

const STATUS_MAP = {
  pending: { label: 'Pending', color: '#F59E0B', bg: '#1A150B' },
  approved: { label: 'Approved', color: '#10B981', bg: '#05120B' },
  rejected: { label: 'Rejected', color: '#EF4444', bg: '#1A0B0B' },
  verified: { label: 'Verified', color: '#A855F7', bg: '#120B1A' },
  banned: { label: 'Banned', color: '#EF4444', bg: '#1A0B0B' },
  deleted: { label: 'Deleted', color: '#6B7280', bg: '#141414' },
  bestChoice: { label: 'Best Choice', color: '#A855F7', bg: '#1A0B2E' },
}

const DOC_BADGE_MAP = {
  pan: { label: 'PAN Card', color: '#A78BFA', bg: 'rgba(167,139,250,0.14)' },
  other: { label: 'Document', color: '#9CA3AF', bg: 'rgba(156,163,175,0.12)' },
}

function getDocMeta(doc) {
  const conf = DOC_BADGE_MAP[doc?.docType] || DOC_BADGE_MAP.other
  return {
    ...conf,
    label: doc?.label || conf.label,
  }
}

function isImageDoc(doc) {
  const type = String(doc?.fileType || '').toLowerCase()
  const target = `${doc?.fileName || ''} ${doc?.fileUrl || ''}`.toLowerCase()
  return type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)(\?|$)/i.test(target)
}

function isPdfDoc(doc) {
  const type = String(doc?.fileType || '').toLowerCase()
  const target = `${doc?.fileName || ''} ${doc?.fileUrl || ''}`.toLowerCase()
  return type === 'application/pdf' || /\.pdf(\?|$)/i.test(target)
}

function getListenerStatus(listener) {
  if (listener.isBanned) return STATUS_MAP.banned
  if (listener.isDeleted) return STATUS_MAP.deleted
  if (listener.isBestChoice) return STATUS_MAP.bestChoice
  if (listener.isVerified || listener.status === 'verified') return STATUS_MAP.verified
  if (listener.status === 'approved') return STATUS_MAP.approved
  if (listener.status === 'pending') return STATUS_MAP.pending
  if (listener.status === 'rejected') return STATUS_MAP.rejected
  return STATUS_MAP.pending
}

const colors = ['#A855F7', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#7C3AED', '#14B8A6', '#8B5CF6']
function getAvatarColor(name) {
  let hash = 0
  if (!name) return colors[0]
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return colors[Math.abs(hash) % colors.length]
}

function getInitials(name) {
  if (!name) return '?'
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
}

function formatDate(dateStr) {
  if (!dateStr) return '—'
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return dateStr
  }
}

export default function ListenerDetailModal({ visible, listener, onClose, onBan, onDelete, onRefresh }) {
  const navigate = useNavigate()
  const [isMessaging, setIsMessaging] = useState(false)
  const [messageText, setMessageText] = useState('')
  const [sendingMessage, setSendingMessage] = useState(false)
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' })
  const [confirmAction, setConfirmAction] = useState(null)
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [showBlockedModal, setShowBlockedModal] = useState(false)
  const [localListener, setLocalListener] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [audioLoaded, setAudioLoaded] = useState(false)
  const [audioDecoding, setAudioDecoding] = useState(false)
  const [audioError, setAudioError] = useState(false)
  const [audioSrc, setAudioSrc] = useState('')
  const [playbackRate, setPlaybackRate] = useState(1)
  const [menuOpen, setMenuOpen] = useState(false)
  const audioRef = useRef(null)
  const menuRef = useRef(null)
  const fileInputRef = useRef(null)
  const objectUrlRef = useRef(null)
  const audioRequestIdRef = useRef(0)
  const [showDocs, setShowDocs] = useState(false)
  const [previewDoc, setPreviewDoc] = useState(null)
  const [downloadingDocId, setDownloadingDocId] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [documents, setDocuments] = useState([])
  const [docsLoading, setDocsLoading] = useState(false)
  const [brokenImages, setBrokenImages] = useState({})
  const [uploadingDoc, setUploadingDoc] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(null)
  const [payouts, setPayouts] = useState([])
  const [payoutsSummary, setPayoutsSummary] = useState({ count: 0, totalPaid: 0, pending: 0, pendingAmount: 0 })
  const [payoutsLoading, setPayoutsLoading] = useState(false)
  const [balanceModal, setBalanceModal] = useState({ visible: false, type: 'earnings' })

  const revokeDecodedAudio = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      revokeDecodedAudio()
    }
  }, [])

  useEffect(() => {
    audioRequestIdRef.current += 1
    if (audioRef.current) {
      audioRef.current.pause()
    }
    revokeDecodedAudio()
    if (listener) {
      setLocalListener(listener)
      setDocuments(Array.isArray(listener.documents) ? listener.documents : [])
      setBrokenImages({})
      setPreviewDoc(null)
      setShowDocs(false)
      setConfirmAction(null)
      setConfirmLoading(false)
      setRejectReason('')
      setPlaying(false)
      setCurrentTime(0)
      setDuration(0)
      setAudioLoaded(false)
      setAudioDecoding(false)
      setAudioError(false)
      setAudioSrc(listener.introAudioUrl || '')
      setPlaybackRate(1)
      setMenuOpen(false)
      setBalanceModal({ visible: false, type: 'earnings' })
      loadPayouts(listener)
      loadDocumentsFor(listener)
    }
  }, [listener])

  useEffect(() => {
    if (!visible) {
      audioRequestIdRef.current += 1
      if (audioRef.current) {
        audioRef.current.pause()
      }
      revokeDecodedAudio()
      setPreviewDoc(null)
      setShowDocs(false)
      setPlaying(false)
      setCurrentTime(0)
      setDuration(0)
      setAudioLoaded(false)
      setAudioDecoding(false)
      setAudioError(false)
      setAudioSrc(listener?.introAudioUrl || '')
    }
  }, [visible, listener])

  const loadDocumentsFor = async (target) => {
    const listenerId = target?._id || target?.id
    if (!listenerId) return
    setDocsLoading(true)
    try {
      const res = await adminAPI.getListenerDocs(listenerId)
      const data = res.data || res || {}
      const list = Array.isArray(data.documents) ? data.documents : (Array.isArray(data) ? data : [])
      setDocuments(list)
    } catch {
      // Keep any documents already provided on the listener detail payload
    } finally {
      setDocsLoading(false)
    }
  }

  const loadPayouts = async (target) => {
    const listenerId = target?._id || target?.id
    if (!listenerId) return
    setPayoutsLoading(true)
    try {
      const res = await adminAPI.getListenerPayouts(listenerId)
      const data = res.data || res || {}
      setPayouts(Array.isArray(data.payouts) ? data.payouts : [])
      setPayoutsSummary(data.summary || { count: 0, totalPaid: 0, pending: 0, pendingAmount: 0 })
    } catch {
      setPayouts([])
      setPayoutsSummary({ count: 0, totalPaid: 0, pending: 0, pendingAmount: 0 })
    } finally {
      setPayoutsLoading(false)
    }
  }

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false)
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [menuOpen])

  const changePlaybackRate = (rate) => {
    setPlaybackRate(rate)
    if (audioRef.current) audioRef.current.playbackRate = rate
    setMenuOpen(false)
  }

  const togglePlay = async () => {
    const audio = audioRef.current
    if (!audio || !audioLoaded) return
    if (playing) {
      audio.pause()
      setPlaying(false)
    } else {
      try {
        await audio.play()
        setPlaying(true)
      } catch {
        setPlaying(false)
      }
    }
  }

  const handleTimeUpdate = () => {
    if (audioRef.current) setCurrentTime(audioRef.current.currentTime)
  }

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      const d = audioRef.current.duration
      if (isFinite(d) && d > 0) {
        setDuration(d)
        setAudioLoaded(true)
        setAudioDecoding(false)
        setAudioError(false)
      }
    }
  }

  const handleAudioError = async () => {
    const rawUrl = localListener?.introAudioUrl
    if (!rawUrl || audioSrc !== rawUrl) {
      setAudioDecoding(false)
      setAudioError(true)
      return
    }
    const reqId = ++audioRequestIdRef.current
    setAudioDecoding(true)
    setAudioError(false)
    try {
      const blobUrl = await decodeAmrUrlToWavBlobUrl(rawUrl)
      if (audioRequestIdRef.current !== reqId) {
        URL.revokeObjectURL(blobUrl)
        return
      }
      revokeDecodedAudio()
      objectUrlRef.current = blobUrl
      setAudioSrc(blobUrl)
    } catch {
      if (audioRequestIdRef.current === reqId) {
        setAudioDecoding(false)
        setAudioError(true)
      }
    }
  }

  const handleSeek = (e) => {
    if (!audioLoaded) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const pct = Math.max(0, Math.min(1, x / rect.width))
    if (audioRef.current) {
      audioRef.current.currentTime = pct * duration
      setCurrentTime(audioRef.current.currentTime)
    }
  }

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0

  const formatTime = (t) => {
    if (!t || !isFinite(t) || t < 0) return '0:00'
    const m = Math.floor(t / 60)
    const s = Math.floor(t % 60)
    return `${m}:${s.toString().padStart(2, '0')}`
  }

  if (!visible || !localListener) return null

  const l = localListener
  const status = getListenerStatus(l)

  const handleToggleBan = () => {
    setConfirmAction({
      type: 'ban',
      title: l.isBanned ? 'Unban Listener' : 'Ban Listener',
      desc: `Are you sure you want to ${l.isBanned ? 'unban' : 'ban'} ${l.name}?`,
      onConfirm: async () => {
        await adminAPI.toggleBanListener(l._id || l.id)
        setLocalListener(prev => ({ ...prev, isBanned: !prev.isBanned }))
        if (onBan) onBan(l._id || l.id, l.isBanned)
        setConfirmAction(null)
        setToast({ visible: true, message: l.isBanned ? 'Listener unbanned' : 'Listener banned', type: 'success' })
      },
    })
  }

  const handleApprove = () => {
    const hasPan = documents.some(d => d.docType === 'pan')
    const kycNote = hasPan
      ? 'PAN Card is attached for verification.'
      : 'Warning: PAN Card has not been uploaded.'
    setConfirmAction({
      type: 'approve',
      title: 'Approve Listener',
      desc: `Approve ${l.name} as a listener? They will be able to accept calls. ${kycNote}`,
      onConfirm: async () => {
        await adminAPI.approveListener(l._id || l.id)
        setLocalListener(prev => ({ ...prev, status: 'approved' }))
        if (onRefresh) onRefresh()
        setConfirmAction(null)
        setToast({ visible: true, message: 'Listener approved', type: 'success' })
      },
    })
  }

  const handleReject = () => {
    setRejectReason('')
    setConfirmAction({
      type: 'reject',
      title: 'Reject Listener',
      desc: `Reject ${l.name}'s application to become a listener?`,
      onConfirm: async (reasonText) => {
        const cleanReason = reasonText?.trim() || ''
        await adminAPI.rejectListener(l._id || l.id, cleanReason || undefined)
        setLocalListener(prev => ({ ...prev, status: 'rejected', rejectionReason: cleanReason }))
        if (onRefresh) onRefresh()
        setConfirmAction(null)
        setRejectReason('')
        setToast({ visible: true, message: 'Listener rejected', type: 'success' })
      },
    })
  }

  const handleToggleVerified = () => {
    setConfirmAction({
      type: 'verified',
      title: l.isVerified ? 'Remove Verified Status' : 'Mark as Verified',
      desc: l.isVerified
        ? `Remove verified badge from ${l.name}?`
        : `Give ${l.name} the verified badge?`,
      onConfirm: async () => {
        await adminAPI.toggleVerified(l._id || l.id)
        setLocalListener(prev => ({ ...prev, isVerified: !prev.isVerified }))
        if (onRefresh) onRefresh()
        setConfirmAction(null)
        setToast({ visible: true, message: l.isVerified ? 'Verified status removed' : 'Listener verified', type: 'success' })
      },
    })
  }

  const handleToggleBestChoice = () => {
    setConfirmAction({
      type: 'bestChoice',
      title: l.isBestChoice ? 'Remove Best Choice' : 'Mark as Best Choice',
      desc: l.isBestChoice
        ? `Remove "${l.name}" from Best Choice?`
        : `Add "${l.name}" to Best Choice?`,
      onConfirm: async () => {
        await adminAPI.toggleBestChoice(l._id || l.id)
        setLocalListener(prev => ({ ...prev, isBestChoice: !prev.isBestChoice }))
        if (onRefresh) onRefresh()
        setConfirmAction(null)
        setToast({ visible: true, message: l.isBestChoice ? 'Removed from Best Choice' : 'Added to Best Choice', type: 'success' })
      },
    })
  }

  const handleDelete = () => {
    setConfirmAction({
      type: 'delete',
      title: 'Delete Listener Permanently',
      desc: `This action cannot be undone. All data for ${l.name} will be permanently removed.`,
      onConfirm: async () => {
        await adminAPI.deleteListener(l._id || l.id)
        setConfirmAction(null)
        if (onDelete) onDelete(l._id || l.id)
        onClose()
        setToast({ visible: true, message: 'Listener deleted', type: 'success' })
      },
    })
  }

  const handleSendMessage = async () => {
    const trimmed = messageText.trim()
    if (!trimmed) return
    try {
      setSendingMessage(true)
      await adminAPI.sendAdminMessage(l.userId || l._id || l.id, trimmed)
      setMessageText('')
      setIsMessaging(false)
      setToast({ visible: true, message: 'Message sent successfully', type: 'success' })
    } catch {
      setToast({ visible: true, message: 'Failed to send message', type: 'error' })
    } finally {
      setSendingMessage(false)
    }
  }

  const loadDocuments = async () => {
    const listenerId = l?._id || l?.id
    if (!listenerId) return
    setDocsLoading(true)
    try {
      const res = await adminAPI.getListenerDocs(listenerId)
      const data = res.data || res || {}
      setDocuments(Array.isArray(data.documents) ? data.documents : (Array.isArray(data) ? data : []))
    } catch {
      setToast({ visible: true, message: 'Failed to load documents', type: 'error' })
    } finally {
      setDocsLoading(false)
    }
  }

  const handleOpenDocs = async () => {
    setShowDocs(true)
    await loadDocuments()
  }

  const handleDownloadDoc = async (doc) => {
    if (!doc?.fileUrl) return
    const key = doc._id || doc.fileUrl
    setDownloadingDocId(key)
    try {
      const response = await fetch(doc.fileUrl)
      if (!response.ok) throw new Error('Download failed')
      const blob = await response.blob()
      const blobUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = doc.fileName || `${getDocMeta(doc).label.toLowerCase().replace(/\s+/g, '-')}`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
    } catch {
      window.open(doc.fileUrl, '_blank', 'noopener,noreferrer')
    } finally {
      setDownloadingDocId(null)
    }
  }

  const handleUploadDoc = async (file) => {
    const listenerId = l?._id || l?.id
    if (!file || !listenerId) return
    const fileType = file.type || 'application/octet-stream'
    setUploadingDoc(true)
    setUploadProgress(0)
    try {
      // 1. Get presigned upload URL
      const urlRes = await adminAPI.getListenerDocUploadUrl(listenerId, {
        fileName: file.name,
        fileType,
      })
      const urlData = urlRes.data || urlRes || {}
      if (!urlData.uploadUrl) throw new Error('No upload URL returned')

      // 2. Upload the file directly to S3 (any size via direct PUT)
      const uploadRes = await fetch(urlData.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': fileType },
        body: file,
      })
      if (!uploadRes.ok) throw new Error('Upload to storage failed')

      // 3. Save metadata
      await adminAPI.addListenerDoc(listenerId, {
        fileName: file.name,
        fileUrl: urlData.fileUrl,
        fileType,
        size: file.size || 0,
      })

      setUploadProgress(100)
      setToast({ visible: true, message: 'Document uploaded successfully', type: 'success' })
      await loadDocuments()
    } catch (e) {
      setToast({ visible: true, message: e.message || 'Failed to upload document', type: 'error' })
    } finally {
      setUploadingDoc(false)
      setUploadProgress(null)
    }
  }

  const handleFileInput = (e) => {
    const file = e.target.files && e.target.files[0]
    if (file) handleUploadDoc(file)
    e.target.value = ''
  }

  const handleDeleteDoc = async (doc) => {
    const listenerId = l?._id || l?.id
    if (!listenerId || !doc) return
    if (!window.confirm(`Delete "${doc.fileName}"? This cannot be undone.`)) return
    try {
      await adminAPI.deleteListenerDoc(listenerId, doc._id)
      setDocuments(prev => prev.filter(d => d._id !== doc._id))
      if (previewDoc?._id === doc._id) setPreviewDoc(null)
      setToast({ visible: true, message: 'Document deleted', type: 'success' })
    } catch {
      setToast({ visible: true, message: 'Failed to delete document', type: 'error' })
    }
  }

  const formatFileSize = (bytes) => {
    if (!bytes) return '—'
    const units = ['B', 'KB', 'MB', 'GB']
    let i = 0
    let n = bytes
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++ }
    return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`
  }

  const formatDocDate = (d) => {
    if (!d) return ''
    try {
      return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    } catch {
      return ''
    }
  }

  const runConfirmAction = async () => {
    if (!confirmAction || confirmLoading) return
    setConfirmLoading(true)
    try {
      await confirmAction.onConfirm(rejectReason)
    } catch (err) {
      const msg = err?.message || 'Action failed. Please try again.'
      if (err?.status === 404) {
        const targetId = l?._id || l?.id
        setConfirmAction(null)
        if (onDelete) onDelete(targetId, msg)
        else if (onRefresh) onRefresh()
        onClose()
        return
      }
      setConfirmAction(null)
      setToast({ visible: true, message: msg, type: 'error' })
    } finally {
      setConfirmLoading(false)
    }
  }

  const avatarColor = getAvatarColor(l.name)

  return (
    <>
      <div className="modal-overlay" style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.85)',
        zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '20px', overflowY: 'auto',
      }} onClick={onClose}>
        <div className="modal-content listener-modal-box" style={{
          width: '100%', maxWidth: 720,
          backgroundColor: 'var(--bg-secondary)', borderRadius: 16,
          padding: 24, border: '1px solid var(--border)',
          maxHeight: '90vh', overflowY: 'auto',
          boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
          position: 'relative',
        }} onClick={e => e.stopPropagation()}>
          <button className="modal-close-btn" onClick={onClose} style={{
            position: 'absolute', top: 16, right: 20, width: 32, height: 32,
            borderRadius: 16, backgroundColor: 'var(--bg-tertiary)', border: 'none',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', color: 'var(--text-primary)', zIndex: 10,
          }}>
            <IoClose size={22} />
          </button>

          {/* Avatar */}
          <div style={{
            width: 80, height: 80, borderRadius: 40, flexShrink: 0,
            border: '3px solid var(--accent)', marginBottom: 10,
            background: `linear-gradient(135deg, ${avatarColor}, ${avatarColor}dd)`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <span style={{ color: '#fff', fontSize: 32, fontWeight: 800 }}>
              {getInitials(l.name)}
            </span>
          </div>

          {/* Name & Phone */}
          <div style={{
            fontSize: 22, fontWeight: 800, color: 'var(--text-primary)',
            fontFamily: 'var(--font-display)', textAlign: 'center',
          }}>
            {l.name}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{l.phone}</div>

          {/* Status Badge */}
          <div style={{
            padding: '4px 12px', borderRadius: 12, marginTop: 8, marginBottom: 12,
            backgroundColor: status.bg,
          }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: status.color }}>
              {status.label}
            </span>
          </div>

          {/* Extra tags */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {l.isVerified && (
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10,
                color: '#A855F7', backgroundColor: '#A855F71a', border: '1px solid #A855F733',
              }}>
                Verified
              </span>
            )}
            {l.isBestChoice && (
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10,
                color: '#A855F7', backgroundColor: '#A855F71a', border: '1px solid #A855F733',
              }}>
                Best Choice
              </span>
            )}
            {l.isOnline && (
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10,
                color: '#10B981', backgroundColor: '#10B9811a', border: '1px solid #10B98133',
              }}>
                Online
              </span>
            )}
          </div>

          {/* Stats Row */}
          <div className="listener-stats-row" style={{ display: 'flex', width: '100%', gap: 4, marginBottom: 16 }}>
            {[
              { label: 'Rating', value: l.avgRating != null ? `${l.avgRating.toFixed(1)} ⭐` : '—' },
              { label: 'Sessions', value: l.totalSessions ?? l.sessionCount ?? 0 },
              { label: 'Earnings', value: l.totalEarnings != null ? `₹${l.totalEarnings.toLocaleString('en-IN')}` : (l.earnings != null ? `₹${l.earnings.toLocaleString('en-IN')}` : '₹0'), editableEarnings: !l.isDeleted },
            ].map((s, i) => (
              <div key={i} className="listener-stat-card" style={{
                flex: 1, textAlign: 'center', backgroundColor: 'var(--bg-tertiary)',
                borderRadius: 16, padding: '12px 4px', border: '1px solid var(--border)',
              }}>
                <div className="listener-stat-value" style={{
                  fontSize: 18, fontWeight: 800, color: 'var(--text-primary)',
                  fontFamily: 'var(--font-display)',
                }}>
                  {s.value}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 2 }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{s.label}</span>
                  {s.editableEarnings && (
                    <button
                      type="button"
                      onClick={() => setBalanceModal({ visible: true, type: 'earnings' })}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 2,
                        background: 'rgba(139, 92, 246, 0.16)', border: 'none',
                        borderRadius: 6, padding: '1px 5px',
                        color: '#C084FC', fontSize: 9.5, fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      <IoCreateOutline size={10} /> Edit
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Details */}
          <div style={{
            width: '100%', backgroundColor: 'var(--bg-tertiary)', borderRadius: 18,
            border: '1px solid var(--border)', marginBottom: 16,
          }}>
            {[
              { label: 'Gender', value: l.gender || 'Not specified', icon: IoPersonOutline },
              { label: 'Age', value: l.age != null ? `${l.age}` : '—', icon: IoPersonOutline },
              { label: 'Language', value: l.language || 'English', icon: IoGlobeOutline },
              { label: 'Email', value: l.email || '—', icon: IoGlobeOutline },
              { label: 'Coins', value: `🪙 ${l.coins || 0}`, icon: IoWalletOutline },
              { label: 'Joined', value: l.createdAt ? formatDate(l.createdAt) : '—', icon: IoCalendarOutline },
              { label: 'Last Active', value: l.lastActive || l.lastActiveAt ? formatDate(l.lastActive || l.lastActiveAt) : 'Recently', icon: IoTimeOutline },
            ].map((item, i, arr) => {
              const Icon = item.icon
              return (
                <div key={i}>
                  <div className="listener-detail-row" style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '11px 16px',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Icon size={16} color="var(--text-muted)" />
                      <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{item.label}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{
                        fontSize: 13, color: 'var(--text-secondary)', fontWeight: 700, textAlign: 'right',
                      }}>{item.value}</span>
                      {item.label === 'Coins' && !l.isDeleted && (
                        <button
                          type="button"
                          onClick={() => setBalanceModal({ visible: true, type: 'coins' })}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                            background: 'rgba(139, 92, 246, 0.15)',
                            border: '1px solid rgba(139, 92, 246, 0.3)',
                            borderRadius: 8, padding: '2px 8px',
                            color: '#C084FC', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                          }}
                        >
                          <IoCreateOutline size={12} /> Edit
                        </button>
                      )}
                    </div>
                  </div>
                  {i < arr.length - 1 && <div style={{ height: 1, backgroundColor: 'var(--border)', margin: '0 16px' }} />}
                </div>
              )
            })}
          </div>

          {/* Skills */}
          {l.skills && l.skills.length > 0 && (
            <div style={{ width: '100%', marginBottom: 16 }}>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 8 }}>
                Skills
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {l.skills.map((skill, i) => (
                  <span key={i} style={{
                    backgroundColor: '#1F2937', padding: '5px 12px', borderRadius: 14,
                    border: '1px solid #374151', fontSize: 12, color: '#D1D5DB',
                  }}>
                    {typeof skill === 'string' ? skill : skill.name || skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Bio */}
          {l.bio && (
            <div style={{ width: '100%', marginBottom: 16 }}>
              <div style={{ fontSize: 14, color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 6 }}>
                Bio
              </div>
              <p style={{
                fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5,
                margin: 0, backgroundColor: 'var(--bg-tertiary)', borderRadius: 14,
                padding: '10px 14px', border: '1px solid var(--border)',
              }}>
                {l.bio}
              </p>
            </div>
          )}

          {/* Intro Audio */}
          {l.introAudioUrl && (
            <div style={{ width: '100%', marginBottom: 16 }}>
              <div style={{
                fontSize: 14, color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 8,
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <IoMic size={16} />
                Intro Audio
              </div>
              <audio
                ref={audioRef}
                src={audioSrc || l.introAudioUrl}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onDurationChange={handleLoadedMetadata}
                onError={handleAudioError}
                onEnded={() => { setPlaying(false); setCurrentTime(0) }}
                onPlay={() => { if (audioRef.current) audioRef.current.playbackRate = playbackRate }}
                preload="metadata"
                style={{ display: 'none' }}
              />
              <div style={{
                display: 'flex', alignItems: 'center', gap: 12,
                backgroundColor: 'var(--bg-tertiary)', borderRadius: 14,
                padding: '10px 14px', border: '1px solid var(--border)',
              }}>
                <button onClick={togglePlay} disabled={!audioLoaded} style={{
                  width: 36, height: 36, borderRadius: 18, border: 'none',
                  background: audioLoaded ? 'var(--accent-gradient)' : 'var(--border)',
                  cursor: audioLoaded ? 'pointer' : 'default',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0, transition: 'transform 0.15s',
                  opacity: audioLoaded ? 1 : 0.5,
                }}
                  onMouseEnter={e => { if (audioLoaded) e.currentTarget.style.transform = 'scale(1.08)' }}
                  onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}>
                  {playing ? <IoPause size={16} color="#fff" /> : <IoPlay size={16} color="#fff" style={{ marginLeft: 2 }} />}
                </button>
                <div onClick={handleSeek} style={{
                  flex: 1, height: 4, borderRadius: 4,
                  backgroundColor: 'var(--border)', cursor: audioLoaded ? 'pointer' : 'default',
                  position: 'relative', overflow: 'hidden',
                }}>
                  <div style={{
                    width: audioLoaded ? `${Math.min(progressPct, 100)}%` : '0%',
                    height: '100%', borderRadius: 4,
                    background: 'var(--accent-gradient)',
                    transition: 'width 0.1s linear',
                  }} />
                </div>
                <span style={{
                  fontSize: 11, color: audioError ? '#EF4444' : 'var(--text-muted)', fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums', flexShrink: 0, minWidth: 70,
                  textAlign: 'right',
                }}>
                  {audioLoaded
                    ? `${formatTime(currentTime)} / ${formatTime(duration)}`
                    : audioDecoding
                      ? 'Loading...'
                      : audioError
                        ? 'Unavailable'
                        : '--:-- / --:--'
                  }
                </span>

                {audioLoaded && (
                  <div ref={menuRef} style={{ position: 'relative', flexShrink: 0 }}>
                    <button onClick={() => setMenuOpen(o => !o)} style={{
                      width: 28, height: 28, borderRadius: 8, border: 'none',
                      background: 'transparent', color: 'var(--text-muted)',
                      cursor: 'pointer', display: 'flex', alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                      <IoEllipsisVertical size={16} />
                    </button>
                    {menuOpen && (
                      <div style={{
                        position: 'absolute', bottom: '100%', right: 0, marginBottom: 6,
                        backgroundColor: 'var(--bg-secondary)', borderRadius: 12,
                        border: '1px solid var(--border)', padding: 6, minWidth: 170,
                        boxShadow: '0 8px 24px rgba(0,0,0,0.4)', zIndex: 10,
                      }}>
                        <div style={{
                          fontSize: 10, color: 'var(--text-muted)', fontWeight: 700,
                          textTransform: 'uppercase', padding: '4px 10px 6px',
                          letterSpacing: '0.5px',
                        }}>
                          Playback Speed
                        </div>
                        {[0.5, 0.75, 1, 1.25, 1.5, 2].map(rate => (
                          <button key={rate} onClick={() => changePlaybackRate(rate)} style={{
                            width: '100%', display: 'flex', alignItems: 'center',
                            justifyContent: 'space-between', padding: '7px 10px',
                            borderRadius: 8, border: 'none', cursor: 'pointer',
                            background: playbackRate === rate ? 'var(--accent-mid)' : 'transparent',
                            color: playbackRate === rate ? 'var(--accent)' : 'var(--text-secondary)',
                            fontSize: 12, fontWeight: playbackRate === rate ? 700 : 500,
                          }}>
                            <span>{rate}x</span>
                            {playbackRate === rate && (
                              <span style={{ fontSize: 10, color: 'var(--accent)' }}>✓</span>
                            )}
                          </button>
                        ))}
                        <div style={{ height: 1, backgroundColor: 'var(--border)', margin: '4px 0' }} />
                        <a
                          href={audioSrc || l.introAudioUrl}
                          download={audioSrc && audioSrc !== l.introAudioUrl ? 'intro-audio.wav' : true}
                          style={{
                            width: '100%', display: 'flex', alignItems: 'center', gap: 8,
                            padding: '7px 10px', borderRadius: 8, textDecoration: 'none',
                            color: 'var(--text-secondary)', fontSize: 12, fontWeight: 500,
                          }}
                        >
                          <IoDownload size={14} />
                          Download
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {!l.isDeleted && (
            <div style={{ width: '100%', marginBottom: 16 }}>
              <OtpOverrideCard
                mode="edit"
                accountId={l.userId || l._id || l.id}
                initialEnabled={Boolean(l.otpOverrideEnabled)}
                initialOtpCode={l.adminOtpCode || ''}
                onSaved={(updated, msg) => {
                  setLocalListener(prev => prev ? {
                    ...prev,
                    otpOverrideEnabled: updated.otpOverrideEnabled,
                    adminOtpCode: updated.adminOtpCode,
                  } : prev)
                  if (onRefresh) onRefresh()
                  setToast({ visible: true, message: msg || 'OTP overwrite settings updated', type: 'success' })
                }}
                onError={(errMsg) => {
                  setToast({ visible: true, message: errMsg || 'Failed to update OTP overwrite', type: 'error' })
                }}
              />
            </div>
          )}

          {/* Documents & Verification */}
          <div style={{ width: '100%', marginBottom: 16 }}>
            <div style={{
              fontSize: 14, color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 8,
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6,
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <IoDocumentText size={16} />
                Verification Documents
                {documents.length > 0 && (
                  <span style={{
                    fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10,
                    color: '#60A5FA', backgroundColor: 'rgba(96,165,250,0.14)', border: '1px solid rgba(96,165,250,0.28)',
                  }}>
                    {documents.length}
                  </span>
                )}
              </span>
              {l.legalDisclaimerAccepted && (
                <span style={{
                  fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10,
                  color: '#34D399', backgroundColor: 'rgba(52,211,153,0.12)', border: '1px solid rgba(52,211,153,0.25)',
                }}>
                  Legal Declaration Accepted
                </span>
              )}
            </div>

            {/* KYC Checklist Pills */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {[
                { key: 'pan', label: 'PAN Card', required: true },
              ].map((item) => {
                const present = documents.some(d => d.docType === item.key)
                const color = present ? '#34D399' : item.required ? '#F59E0B' : '#9CA3AF'
                const bg = present ? 'rgba(52,211,153,0.12)' : item.required ? 'rgba(245,158,11,0.12)' : 'rgba(156,163,175,0.1)'
                return (
                  <span key={item.key} style={{
                    fontSize: 10.5, fontWeight: 700, padding: '3px 9px', borderRadius: 10,
                    color, backgroundColor: bg, border: `1px solid ${color}40`,
                  }}>
                    {item.label}: {present ? 'Uploaded' : 'Missing'}
                  </span>
                )
              })}
            </div>

            <div className="listener-action-row" style={{ display: 'flex', gap: 8, width: '100%', marginBottom: documents.length > 0 ? 10 : 0 }}>
              <button onClick={() => fileInputRef.current && fileInputRef.current.click()} disabled={uploadingDoc}
                style={{
                  flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  padding: '12px 0', borderRadius: 14, border: 'none', cursor: uploadingDoc ? 'default' : 'pointer',
                  backgroundColor: 'var(--accent-light)', color: 'var(--accent)', fontSize: 13, fontWeight: 700,
                  opacity: uploadingDoc ? 0.6 : 1,
                }}>
                {uploadingDoc ? (
                  <>
                    <IoCloudUploadOutline size={17} />
                    {uploadProgress != null && uploadProgress < 100 ? 'Uploading...' : 'Saving...'}
                  </>
                ) : (
                  <>
                    <IoCloudUploadOutline size={17} />
                    Upload Docs
                  </>
                )}
              </button>
              <button onClick={handleOpenDocs}
                style={{
                  flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  padding: '12px 0', borderRadius: 14, border: '1px solid var(--border)', cursor: 'pointer',
                  backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 700,
                }}>
                <IoFolderOpenOutline size={17} />
                Show Docs{documents.length > 0 ? ` (${documents.length})` : ''}
              </button>
            </div>

            {/* Quick Inline Preview Cards for Submitted Docs */}
            {documents.length > 0 && (
              <div className="kyc-docs-grid" style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 8,
              }}>
                {documents.map((doc) => {
                  const meta = getDocMeta(doc)
                  const isImg = isImageDoc(doc)
                  const isPdf = isPdfDoc(doc)
                  const docKey = doc._id || doc.fileUrl
                  const isDownloading = downloadingDocId === docKey
                  return (
                    <div key={docKey} style={{
                      backgroundColor: 'var(--bg-tertiary)', borderRadius: 14,
                      padding: 10, border: '1px solid var(--border)',
                      display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0,
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{
                          fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 8,
                          color: meta.color, backgroundColor: meta.bg, border: `1px solid ${meta.color}33`,
                        }}>
                          {meta.label}
                        </span>
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                          {doc.uploadedBy || 'Admin'}
                        </span>
                      </div>

                      {isImg && !brokenImages[docKey] ? (
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          style={{
                            width: '100%', height: 104, borderRadius: 10, overflow: 'hidden',
                            backgroundColor: '#111', border: '1px solid var(--border)',
                            padding: 0, cursor: 'pointer', position: 'relative',
                          }}
                          title="Click to preview"
                        >
                          <img
                            src={doc.fileUrl}
                            alt={doc.fileName}
                            onError={() => setBrokenImages(prev => ({ ...prev, [docKey]: true }))}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                        </button>
                      ) : isImg ? (
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          style={{
                            width: '100%', height: 64, borderRadius: 10,
                            backgroundColor: 'rgba(239,68,68,0.08)',
                            border: '1px solid rgba(239,68,68,0.25)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                            cursor: 'pointer', color: '#F87171', fontSize: 11.5, fontWeight: 700,
                          }}
                        >
                          <IoImageOutline size={18} />
                          <span>Image unavailable</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          style={{
                            width: '100%', height: 64, borderRadius: 10,
                            backgroundColor: isPdf ? 'rgba(239,68,68,0.08)' : 'var(--bg-secondary)',
                            border: `1px solid ${isPdf ? 'rgba(239,68,68,0.25)' : 'var(--border)'}`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                            cursor: 'pointer', color: isPdf ? '#F87171' : 'var(--text-secondary)',
                            fontSize: 12, fontWeight: 700,
                          }}
                        >
                          <IoDocumentText size={20} />
                          <span>{isPdf ? 'PDF Document' : 'View File'}</span>
                        </button>
                      )}

                      <div style={{ minWidth: 0 }}>
                        <div style={{
                          fontSize: 12, color: 'var(--text-primary)', fontWeight: 600,
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        }} title={doc.fileName}>
                          {doc.fileName}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                          {formatFileSize(doc.size)}{doc.uploadedAt ? ` · ${formatDocDate(doc.uploadedAt)}` : ''}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          style={{
                            flex: 1, height: 32, borderRadius: 8,
                            backgroundColor: 'var(--accent-light)', color: 'var(--accent)',
                            border: 'none', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                          }}
                        >
                          <IoEyeOutline size={14} />
                          Show
                        </button>
                        <button
                          onClick={() => handleDownloadDoc(doc)}
                          disabled={isDownloading}
                          style={{
                            flex: 1, height: 32, borderRadius: 8,
                            backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)',
                            border: '1px solid var(--border)', fontSize: 11.5, fontWeight: 700,
                            cursor: isDownloading ? 'default' : 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                            opacity: isDownloading ? 0.6 : 1,
                          }}
                        >
                          <IoDownload size={14} />
                          {isDownloading ? '...' : 'Download'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <input ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={handleFileInput} />
          </div>

          {/* Payout History */}
          <div style={{ width: '100%', marginBottom: 16 }}>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              marginBottom: 8,
            }}>
              <div style={{
                fontSize: 14, color: 'var(--text-secondary)', fontWeight: 700,
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <IoCashOutline size={16} />
                Payout History
                {payouts.length > 0 && (
                  <span style={{
                    fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10,
                    color: '#A78BFA', backgroundColor: '#A78BFA1a', border: '1px solid #A78BFA33',
                  }}>
                    {payouts.length}
                  </span>
                )}
              </div>
              {payouts.length > 0 && (
                <button onClick={() => navigate('/payouts')}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 3,
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: 'var(--accent)', fontSize: 11.5, fontWeight: 700,
                  }}>
                  View All <IoArrowForward size={12} />
                </button>
              )}
            </div>

            {payoutsLoading ? (
              <div style={{
                padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13,
                backgroundColor: 'var(--bg-tertiary)', borderRadius: 14, border: '1px solid var(--border)',
              }}>
                Loading payout history...
              </div>
            ) : payouts.length === 0 ? (
              <div style={{
                padding: '16px 14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13,
                backgroundColor: 'var(--bg-tertiary)', borderRadius: 14, border: '1px dashed var(--border)',
              }}>
                <IoCashOutline size={24} color="var(--border)" style={{ marginBottom: 6 }} />
                <div>No payout requests yet.</div>
                <div style={{ fontSize: 11, marginTop: 4 }}>This listener hasn't requested a payout.</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {/* Summary chips */}
                {(payoutsSummary.totalPaid > 0 || payoutsSummary.pending > 0) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 2 }}>
                    {payoutsSummary.totalPaid > 0 && (
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                        fontSize: 10.5, fontWeight: 700, padding: '4px 10px', borderRadius: 10,
                        color: '#10B981', backgroundColor: '#10B9811a', border: '1px solid #10B98133',
                      }}>
                        Paid ₹{payoutsSummary.totalPaid.toLocaleString('en-IN')}
                      </span>
                    )}
                    {payoutsSummary.pending > 0 && (
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                        fontSize: 10.5, fontWeight: 700, padding: '4px 10px', borderRadius: 10,
                        color: '#F59E0B', backgroundColor: '#F59E0B1a', border: '1px solid #F59E0B33',
                      }}>
                        Pending ₹{payoutsSummary.pendingAmount.toLocaleString('en-IN')} ({payoutsSummary.pending})
                      </span>
                    )}
                  </div>
                )}

                {payouts.map(p => {
                  const conf = PAYOUT_STATUS[p.status] || PAYOUT_STATUS.pending
                  return (
                    <div key={p._id} style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      backgroundColor: 'var(--bg-tertiary)', borderRadius: 14,
                      padding: '10px 12px', border: '1px solid var(--border)',
                    }}>
                      <div style={{
                        width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                        backgroundColor: conf.bg, color: conf.color,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        <IoCashOutline size={18} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 800, color: '#fff' }}>
                            ₹{p.amount.toLocaleString('en-IN')}
                          </span>
                          {p.tdsAmount > 0 && (
                            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              net ₹{p.netAmount.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                          {formatDate(p.createdAt)}
                          {p.transactionId ? ` · ${p.transactionId}` : ''}
                        </div>
                      </div>
                      <span style={{
                        flexShrink: 0, fontSize: 10, fontWeight: 700,
                        padding: '3px 9px', borderRadius: 9,
                        backgroundColor: conf.bg, color: conf.color,
                      }}>
                        {conf.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          {!l.isDeleted && (
            <>
              <div className="listener-action-row" style={{ display: 'flex', gap: 12, width: '100%' }}>
                <button onClick={handleToggleBan}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    padding: '13px 0', borderRadius: 16, border: 'none', cursor: 'pointer',
                    backgroundColor: l.isBanned ? 'var(--success-light)' : 'var(--error-light)',
                    color: l.isBanned ? 'var(--success)' : 'var(--error)', fontSize: 14, fontWeight: 700,
                  }}>
                  <IoBan size={18} />
                  {l.isBanned ? 'Unban' : 'Ban'}
                </button>
                <button onClick={() => setIsMessaging(true)}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    padding: '13px 0', borderRadius: 16, border: 'none', cursor: 'pointer',
                    backgroundColor: 'var(--accent-light)', color: 'var(--accent)', fontSize: 14, fontWeight: 700,
                  }}>
                  <IoChatbubble size={18} />
                  Message
                </button>
              </div>

              <button onClick={() => setShowBlockedModal(true)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  padding: '13px 0', borderRadius: 16, border: 'none', cursor: 'pointer', marginTop: 8,
                  backgroundColor: 'rgba(168, 85, 247, 0.12)', color: '#C084FC', fontSize: 14, fontWeight: 700,
                }}>
                <IoBan size={18} />
                View Blocked List
              </button>

              <button onClick={() => setBalanceModal({ visible: true, type: 'earnings' })}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  padding: '13px 0', borderRadius: 16, border: '1px solid rgba(52, 211, 153, 0.28)',
                  cursor: 'pointer', marginTop: 8,
                  backgroundColor: 'rgba(52, 211, 153, 0.12)', color: '#34D399', fontSize: 14, fontWeight: 700,
                }}>
                <IoWalletOutline size={18} />
                Edit Balance (Earnings / Coins)
              </button>

              {/* Status-specific & Toggle actions */}
              <div className="listener-action-row" style={{ display: 'flex', gap: 8, width: '100%', marginTop: 8 }}>
                {(l.status === 'pending') && (
                  <>
                    <button onClick={handleApprove}
                      style={{
                        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        padding: '13px 0', borderRadius: 16, border: 'none', cursor: 'pointer',
                        backgroundColor: 'var(--success-light)', color: 'var(--success)', fontSize: 14, fontWeight: 700,
                      }}>
                      <IoCheckmarkCircle size={18} />
                      Approve
                    </button>
                    <button onClick={handleReject}
                      style={{
                        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        padding: '13px 0', borderRadius: 16, border: 'none', cursor: 'pointer',
                        backgroundColor: 'var(--error-light)', color: 'var(--error)', fontSize: 14, fontWeight: 700,
                      }}>
                      <IoAlertCircle size={18} />
                      Reject
                    </button>
                  </>
                )}
              </div>

              <div className="listener-action-row" style={{ display: 'flex', gap: 8, width: '100%', marginTop: 8 }}>
                <button onClick={handleToggleVerified}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    padding: '13px 0', borderRadius: 16, border: 'none', cursor: 'pointer',
                    backgroundColor: l.isVerified ? 'rgba(239,68,68,0.1)' : 'rgba(168,85,247,0.1)',
                    color: l.isVerified ? '#EF4444' : '#A855F7', fontSize: 14, fontWeight: 700,
                  }}>
                  <IoShieldCheckmark size={18} />
                  {l.isVerified ? 'Remove Verified' : 'Verify'}
                </button>
                <button onClick={handleToggleBestChoice}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    padding: '13px 0', borderRadius: 16, border: 'none', cursor: 'pointer',
                    backgroundColor: l.isBestChoice ? 'rgba(239,68,68,0.1)' : 'rgba(168,85,247,0.1)',
                    color: l.isBestChoice ? '#EF4444' : '#A855F7', fontSize: 14, fontWeight: 700,
                  }}>
                  <IoStar size={18} />
                  {l.isBestChoice ? 'Remove Best Choice' : 'Best Choice'}
                </button>
              </div>
            </>
          )}

          <button onClick={handleDelete}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              padding: '13px 0', borderRadius: 16, border: 'none', cursor: 'pointer', marginTop: 8,
              backgroundColor: 'var(--error-light)', color: 'var(--error)', fontSize: 14, fontWeight: 700,
            }}>
            <IoTrashOutline size={18} />
            Delete Listener Permanently
          </button>

          <div style={{ height: 40 }} />
        </div>
      </div>

      {/* Message Dialog */}
      {isMessaging && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 1100,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '5%',
        }}>
          <div style={{
            width: '100%', maxWidth: 400, backgroundColor: 'var(--bg-secondary)',
            borderRadius: 24, padding: '24px 24px', border: '1px solid var(--border)',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: 28,
              backgroundColor: 'var(--accent-light)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12,
            }}>
              <IoChatbubble size={28} color="var(--accent)" />
            </div>
            <h3 style={{
              fontSize: 18, fontWeight: 800, color: 'var(--text-primary)',
              fontFamily: 'var(--font-display)', margin: '0 0 8px',
            }}>
              Send Message
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', margin: '0 0 20px' }}>
              Send a support message directly to {l.name}.
            </p>
            <textarea
              value={messageText}
              onChange={e => setMessageText(e.target.value)}
              placeholder="Type your message here..."
              rows={4}
              style={{
                width: '100%', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
                borderRadius: 14, color: 'var(--text-primary)', padding: 12, fontSize: 13.5,
                outline: 'none', resize: 'none', marginBottom: 20, fontFamily: 'inherit',
              }}
            />
            <div style={{ display: 'flex', gap: 12, width: '100%' }}>
              <button onClick={() => { setIsMessaging(false); setMessageText('') }} disabled={sendingMessage}
                style={{
                  flex: 1, height: 44, borderRadius: 30, border: '1.5px solid #3F3F46',
                  backgroundColor: 'transparent', color: '#A1A1AA', fontSize: 14, fontWeight: 700, cursor: 'pointer',
                }}>
                Cancel
              </button>
              <button onClick={handleSendMessage} disabled={sendingMessage || !messageText.trim()}
                style={{
                  flex: 1, height: 44, borderRadius: 30, border: 'none', cursor: 'pointer',
                  background: 'var(--accent-gradient)',
                  color: '#FFF', fontSize: 14, fontWeight: 700,
                }}>
                {sendingMessage ? 'Sending...' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Documents Viewer Dialog */}
      {showDocs && (
        <div className="listener-docs-overlay" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 1150,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '5%',
        }} onClick={() => setShowDocs(false)}>
          <div className="listener-docs-box" style={{
            width: '100%', maxWidth: 500, backgroundColor: 'var(--bg-secondary)',
            borderRadius: 24, padding: '24px 20px', border: '1px solid var(--border)',
            display: 'flex', flexDirection: 'column', maxHeight: '82vh',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <IoFolderOpenOutline size={20} color="var(--accent)" />
                <h3 style={{
                  fontSize: 18, fontWeight: 800, color: 'var(--text-primary)',
                  fontFamily: 'var(--font-display)', margin: 0,
                }}>
                  Documents ({documents.length})
                </h3>
              </div>
              <button onClick={() => setShowDocs(false)} style={{
                width: 32, height: 32, borderRadius: 16, backgroundColor: 'var(--bg-tertiary)',
                border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', color: 'var(--text-primary)',
              }}>
                <IoClose size={20} />
              </button>
            </div>

            {docsLoading ? (
              <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                Loading documents...
              </div>
            ) : documents.length === 0 ? (
              <div style={{
                padding: '24px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13,
                backgroundColor: 'var(--bg-tertiary)', borderRadius: 16, border: '1px dashed var(--border)',
              }}>
                <IoDocumentText size={28} color="var(--border)" style={{ marginBottom: 8 }} />
                <div>No documents uploaded yet.</div>
                <div style={{ fontSize: 11, marginTop: 4 }}>Use "Upload Docs" to add files.</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
                {documents.map(doc => {
                  const meta = getDocMeta(doc)
                  const isImg = isImageDoc(doc)
                  const docKey = doc._id || doc.fileUrl
                  const isDownloading = downloadingDocId === docKey
                  return (
                    <div key={docKey} style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      backgroundColor: 'var(--bg-tertiary)', borderRadius: 14,
                      padding: '10px 12px', border: '1px solid var(--border)',
                    }}>
                      {isImg && !brokenImages[docKey] ? (
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          style={{
                            width: 44, height: 44, borderRadius: 10, flexShrink: 0,
                            overflow: 'hidden', border: '1px solid var(--border)',
                            padding: 0, cursor: 'pointer', backgroundColor: '#111',
                          }}
                          title="Preview image"
                        >
                          <img
                            src={doc.fileUrl}
                            alt={doc.fileName}
                            onError={() => setBrokenImages(prev => ({ ...prev, [docKey]: true }))}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        </button>
                      ) : (
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          style={{
                            width: 44, height: 44, borderRadius: 10, flexShrink: 0,
                            backgroundColor: brokenImages[docKey] ? 'rgba(239,68,68,0.12)' : 'var(--accent-light)',
                            color: brokenImages[docKey] ? '#F87171' : 'var(--accent)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            border: 'none', cursor: 'pointer',
                          }}
                          title="Preview document"
                        >
                          {brokenImages[docKey] ? <IoImageOutline size={20} /> : <IoDocumentText size={20} />}
                        </button>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2, flexWrap: 'wrap' }}>
                          <span style={{
                            fontSize: 9.5, fontWeight: 700, padding: '1px 7px', borderRadius: 8,
                            color: meta.color, backgroundColor: meta.bg,
                          }}>
                            {meta.label}
                          </span>
                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                            {doc.uploadedBy || 'Admin'}
                          </span>
                        </div>
                        <div style={{
                          fontSize: 13, color: '#fff', fontWeight: 600,
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        }} title={doc.fileName}>
                          {doc.fileName}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                          {formatFileSize(doc.size)}{doc.uploadedAt ? ` · ${formatDocDate(doc.uploadedAt)}` : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => setPreviewDoc(doc)}
                        title="Show document"
                        style={{
                          width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                          backgroundColor: 'var(--accent-light)', border: 'none',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: 'var(--accent)', cursor: 'pointer',
                        }}
                      >
                        <IoEyeOutline size={16} />
                      </button>
                      <button
                        onClick={() => handleDownloadDoc(doc)}
                        disabled={isDownloading}
                        title="Download document"
                        style={{
                          width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                          backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: 'var(--text-secondary)', cursor: isDownloading ? 'default' : 'pointer',
                          opacity: isDownloading ? 0.6 : 1,
                        }}
                      >
                        <IoDownload size={15} />
                      </button>
                      <button onClick={() => handleDeleteDoc(doc)}
                        title="Delete document"
                        style={{
                          width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                          backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: '#EF4444', cursor: 'pointer',
                        }}>
                        <IoTrashOutline size={15} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, width: '100%', marginTop: 16 }}>
              <button onClick={() => fileInputRef.current && fileInputRef.current.click()} disabled={uploadingDoc}
                style={{
                  flex: 1, height: 42, borderRadius: 30, border: 'none', cursor: uploadingDoc ? 'default' : 'pointer',
                  background: 'var(--accent-gradient)',
                  color: '#FFF', fontSize: 13, fontWeight: 700,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  opacity: uploadingDoc ? 0.6 : 1,
                }}>
                <IoCloudUploadOutline size={16} />
                {uploadingDoc ? 'Uploading...' : 'Upload Doc'}
              </button>
              <button onClick={() => setShowDocs(false)}
                style={{
                  flex: 1, height: 42, borderRadius: 30, border: '1.5px solid #3F3F46',
                  backgroundColor: 'transparent', color: '#A1A1AA', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Lightbox */}
      {previewDoc && (
        <div className="doc-preview-overlay" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.9)', zIndex: 1250,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '20px',
        }} onClick={() => setPreviewDoc(null)}>
          <div className="doc-preview-box" style={{
            width: '100%', maxWidth: 760, maxHeight: '90vh',
            backgroundColor: 'var(--bg-secondary)', borderRadius: 20,
            padding: 20, border: '1px solid var(--border)',
            display: 'flex', flexDirection: 'column', gap: 12,
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{
                    fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 8,
                    color: getDocMeta(previewDoc).color, backgroundColor: getDocMeta(previewDoc).bg,
                  }}>
                    {getDocMeta(previewDoc).label}
                  </span>
                  <span style={{
                    fontSize: 14, fontWeight: 700, color: 'var(--text-primary)',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {previewDoc.fileName}
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <a
                  href={previewDoc.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '7px 12px', borderRadius: 10,
                    backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
                    color: 'var(--text-secondary)', fontSize: 12, fontWeight: 600,
                  }}
                >
                  <IoOpenOutline size={14} />
                  Open
                </a>
                <button
                  onClick={() => handleDownloadDoc(previewDoc)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '7px 12px', borderRadius: 10,
                    background: 'var(--accent-gradient)', border: 'none',
                    color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  <IoDownload size={14} />
                  Download
                </button>
                <button onClick={() => setPreviewDoc(null)} style={{
                  width: 32, height: 32, borderRadius: 16, backgroundColor: 'var(--bg-tertiary)',
                  border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', color: 'var(--text-primary)',
                }}>
                  <IoClose size={18} />
                </button>
              </div>
            </div>

            <div style={{
              flex: 1, minHeight: 240, maxHeight: '72vh',
              backgroundColor: '#0B0B0B', borderRadius: 14,
              border: '1px solid var(--border)', overflow: 'hidden',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {isImageDoc(previewDoc) && !brokenImages[previewDoc._id || previewDoc.fileUrl] ? (
                <img
                  src={previewDoc.fileUrl}
                  alt={previewDoc.fileName}
                  onError={() => {
                    const k = previewDoc._id || previewDoc.fileUrl
                    setBrokenImages(prev => ({ ...prev, [k]: true }))
                  }}
                  style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', display: 'block' }}
                />
              ) : isImageDoc(previewDoc) ? (
                <div style={{ padding: 24, textAlign: 'center', color: '#F87171', fontSize: 13 }}>
                  <IoImageOutline size={36} color="#F87171" style={{ marginBottom: 8 }} />
                  <div>Uploaded image file is unreadable or corrupted. Re-upload or reject and ask the applicant to resubmit.</div>
                </div>
              ) : isPdfDoc(previewDoc) ? (
                <iframe
                  className="doc-preview-frame"
                  src={previewDoc.fileUrl}
                  title={previewDoc.fileName}
                  style={{ width: '100%', height: '68vh', border: 'none', backgroundColor: '#fff' }}
                />
              ) : (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                  <IoDocumentText size={36} color="var(--text-muted)" style={{ marginBottom: 8 }} />
                  <div>Preview unavailable for this file type. Use Open or Download above.</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Dialog */}
      {confirmAction && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 1200,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '5%',
        }}>
          <div className="confirm-dialog" style={{
            width: '100%', maxWidth: 400, backgroundColor: 'var(--bg-secondary)',
            borderRadius: 24, padding: '24px 24px', border: '1px solid var(--border)',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: 28,
              backgroundColor: confirmAction.type === 'delete'
                ? 'var(--error-light)'
                : confirmAction.type === 'ban'
                  ? 'var(--error-light)'
                  : 'rgba(16,185,129,0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12,
            }}>
              {confirmAction.type === 'delete'
                ? <IoTrashOutline size={28} color="var(--error)" />
                : confirmAction.type === 'ban'
                  ? <IoBan size={28} color="var(--accent)" />
                  : confirmAction.type === 'reject'
                    ? <IoAlertCircle size={28} color="#EF4444" />
                    : <IoCheckmarkCircle size={28} color="#10B981" />
              }
            </div>
            <h3 style={{
              fontSize: 18, fontWeight: 800, color: 'var(--text-primary)',
              fontFamily: 'var(--font-display)', margin: '0 0 8px',
            }}>
              {confirmAction.title}
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', margin: '0 0 16px', lineHeight: 1.5 }}>
              {confirmAction.desc}
            </p>
            {confirmAction.type === 'reject' && (
              <textarea
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="Optional rejection reason (e.g., blurry PAN card)"
                rows={3}
                style={{
                  width: '100%', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
                  borderRadius: 12, color: 'var(--text-primary)', padding: 10, fontSize: 12.5,
                  outline: 'none', resize: 'none', marginBottom: 16, fontFamily: 'inherit',
                }}
              />
            )}
            <div style={{ display: 'flex', gap: 12, width: '100%' }}>
              <button onClick={() => { setConfirmAction(null); setRejectReason('') }} disabled={confirmLoading}
                style={{
                  flex: 1, height: 44, borderRadius: 30, border: '1.5px solid #3F3F46',
                  backgroundColor: 'transparent', color: '#A1A1AA', fontSize: 14, fontWeight: 700,
                  cursor: confirmLoading ? 'not-allowed' : 'pointer', opacity: confirmLoading ? 0.6 : 1,
                }}>
                Cancel
              </button>
              <button onClick={runConfirmAction} disabled={confirmLoading}
                style={{
                  flex: 1, height: 44, borderRadius: 30, border: 'none',
                  cursor: confirmLoading ? 'not-allowed' : 'pointer',
                  opacity: confirmLoading ? 0.7 : 1,
                  background: confirmAction.type === 'delete'
                    ? 'linear-gradient(to right, var(--error), #DC2626)'
                    : confirmAction.type === 'reject'
                      ? 'linear-gradient(to right, #EF4444, #DC2626)'
                      : 'var(--accent-gradient)',
                  color: '#FFF', fontSize: 14, fontWeight: 700,
                }}>
                {confirmLoading ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastNotification
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onDismiss={() => setToast(prev => ({ ...prev, visible: false }))}
      />

      <BlockedListModal
        visible={showBlockedModal}
        userId={l.userId || l._id || l.id}
        userName={l.displayName || l.name}
        onClose={() => setShowBlockedModal(false)}
      />

      <BalanceEditModal
        visible={balanceModal.visible}
        account={{
          id: l.userId || l._id || l.id,
          name: l.displayName || l.name,
          phone: l.phone,
          role: 'LISTENER',
          isListener: true,
          coins: l.coins || 0,
          totalEarnings: l.totalEarnings ?? l.earnings ?? 0,
          earnings: l.totalEarnings ?? l.earnings ?? 0,
        }}
        initialBalanceType={balanceModal.type}
        onClose={() => setBalanceModal(prev => ({ ...prev, visible: false }))}
        onSuccess={(updated, msg) => {
          setLocalListener(prev => prev ? {
            ...prev,
            coins: typeof updated?.coins === 'number' ? updated.coins : prev.coins,
            totalEarnings: typeof updated?.earnings === 'number' ? updated.earnings : prev.totalEarnings,
            earnings: typeof updated?.earnings === 'number' ? updated.earnings : prev.earnings,
          } : prev)
          if (onRefresh) onRefresh()
          setToast({ visible: true, message: msg || 'Balance updated successfully', type: 'success' })
        }}
      />
    </>
  )
}
