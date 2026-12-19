import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IoChevronBack, IoSearch, IoMic, IoPersonAddOutline, IoKeyOutline,
} from 'react-icons/io5'
import { adminAPI } from '../utils/api'
import { sortByLatest } from '../utils/sortByLatest'
import ListenerDetailModal from '../components/admin/ListenerDetailModal'
import CreateProfileModal from '../components/admin/CreateProfileModal'
import ToastNotification from '../components/shared/ToastNotification'
import { Skeleton } from '../components/admin/Skeleton'
import { DateRangeFilterBar } from '../components/admin/DateRangeFilter'

const avatarGradients = [
  'var(--accent-gradient)',
  'linear-gradient(135deg, #A855F7, #7C3AED)',
  'linear-gradient(135deg, #10B981, #059669)',
  'linear-gradient(135deg, #F59E0B, #D97706)',
  'linear-gradient(135deg, #EF4444, #DC2626)',
  'linear-gradient(135deg, #EC4899, #DB2777)',
  'linear-gradient(135deg, #14B8A6, #0D9488)',
  'linear-gradient(135deg, #8B5CF6, #6D28D9)',
]

const getAvatarGradient = (id) => {
  return avatarGradients[Number(id) % avatarGradients.length] || avatarGradients[0]
}

const TABS = ['All', 'Online', 'Pending', 'Approved', 'Verified', 'Best Choice', 'Rejected', 'Deleted']

const STATUS_MAP = {
  pending: { label: 'Pending', color: '#F59E0B', bg: '#1A150B' },
  approved: { label: 'Approved', color: '#10B981', bg: '#05120B' },
  rejected: { label: 'Rejected', color: '#EF4444', bg: '#1A0B0B' },
  verified: { label: 'Verified', color: 'var(--accent)', bg: '#120B1A' },
  banned: { label: 'Banned', color: '#EF4444', bg: '#1A0B0B' },
  deleted: { label: 'Deleted', color: 'var(--text-muted)', bg: 'var(--bg-tertiary)' },
  bestChoice: { label: 'Best Choice', color: '#A855F7', bg: '#1A0B2E' },
}

function getStatusBadge(listener) {
  if (listener.isBanned) return STATUS_MAP.banned
  if (listener.isDeleted) return STATUS_MAP.deleted
  if (listener.status === 'verified' || listener.isVerified) return STATUS_MAP.verified
  if (listener.status === 'approved') return STATUS_MAP.approved
  if (listener.status === 'pending') return STATUS_MAP.pending
  if (listener.status === 'rejected') return STATUS_MAP.rejected
  if (listener.isBestChoice) return STATUS_MAP.bestChoice
  return STATUS_MAP.pending
}

function getTags(listener) {
  const tags = []
  if (listener.isVerified) tags.push({ label: 'Verified', color: 'var(--accent)' })
  if (listener.isBestChoice) tags.push({ label: 'Best Choice', color: '#A855F7' })
  if (listener.isBanned) tags.push({ label: 'Banned', color: '#EF4444' })
  if (listener.isDeleted) tags.push({ label: 'Deleted', color: 'var(--text-muted)' })
  return tags
}

function getInitials(name) {
  if (!name) return '?'
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
}

const colors = ['var(--accent)', '#A855F7', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#7C3AED']
function getAvatarColor(name) {
  let hash = 0
  if (!name) return colors[0]
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return colors[Math.abs(hash) % colors.length]
}

export default function Listeners() {
  const navigate = useNavigate()
  const [refreshKey, setRefreshKey] = useState(0)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [listeners, setListeners] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [activeTab, setActiveTab] = useState('All')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [counts, setCounts] = useState({})
  const searchDebounceRef = useRef(null)
  const [selectedListener, setSelectedListener] = useState(null)
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' })

  const fetchListeners = useCallback(async (params = {}) => {
    setLoading(true)
    try {
      const res = await adminAPI.getListeners({ limit: 500, ...params })
      const responseData = res.data || res || {}
      const listenersList = responseData.listeners || responseData || []
      setListeners(sortByLatest(Array.isArray(listenersList) ? listenersList : [], ['createdAt', 'updatedAt']))
      if (responseData.counts) setCounts(responseData.counts)
    } catch (e) {
      setToast({ visible: true, message: e.message || 'Failed to load listeners', type: 'error' })
      setListeners([])
    } finally {
      setLoading(false)
    }
  }, [])

  // Re-fetch when refreshKey changes (after ban/delete actions) — keep the
  // active period/search filters so the refreshed list and counts stay scoped.
  useEffect(() => {
    if (refreshKey > 0) fetchListeners({ startDate, endDate, search: debouncedSearch })
  }, [refreshKey, fetchListeners, startDate, endDate, debouncedSearch])

  // Debounce the search before refetching — the list itself filters on every
  // keystroke, but the backend (counts) only needs the settled search term.
  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    searchDebounceRef.current = setTimeout(() => {
      setDebouncedSearch(search)
    }, 400)
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    }
  }, [search])

  useEffect(() => {
    fetchListeners({ startDate, endDate, search: debouncedSearch })
  }, [fetchListeners, startDate, endDate, debouncedSearch])

  const handlePresetPeriod = (days) => {
    if (days === 'all') {
      setStartDate('')
      setEndDate('')
      return
    }
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - days)
    setStartDate(start.toISOString().split('T')[0])
    setEndDate(end.toISOString().split('T')[0])
  }

  const handleClearFilters = () => {
    setStartDate('')
    setEndDate('')
  }

  const filteredListeners = listeners.filter(l => {
    const name = (l.name || '').toLowerCase()
    const username = (l.username || '').toLowerCase()
    const phone = (l.phone || '').toLowerCase()
    const s = search.toLowerCase()
    if (s && !name.includes(s) && !username.includes(s) && !phone.includes(s)) return false
    if (activeTab === 'All') return true
    if (activeTab === 'Online') return l.isOnline && !l.isBanned && !l.isDeleted
    if (activeTab === 'Pending') return l.status === 'pending' && !l.isBanned && !l.isDeleted
    if (activeTab === 'Approved') return l.status === 'approved' && !l.isBanned && !l.isDeleted
    if (activeTab === 'Verified') return l.isVerified && !l.isBanned && !l.isDeleted
    if (activeTab === 'Best Choice') return l.isBestChoice && !l.isBanned && !l.isDeleted
    if (activeTab === 'Rejected') return l.status === 'rejected' && !l.isBanned && !l.isDeleted
    if (activeTab === 'Deleted') return l.isDeleted
    return true
  })

  const handleOpenDetail = async (listener) => {
    const targetId = listener._id || listener.id
    try {
      const res = await adminAPI.getListenerDetail(targetId)
      const detail = res.data || res.listener || res
      if (detail && typeof detail === 'object') {
        setSelectedListener({ ...listener, ...detail })
      } else {
        setSelectedListener({ ...listener })
      }
    } catch (e) {
      if (e?.status === 404) {
        setListeners(prev => prev.filter(item => (item._id || item.id) !== targetId))
        setRefreshKey(k => k + 1)
        setToast({ visible: true, message: 'Listener no longer exists — list refreshed', type: 'error' })
        return
      }
      setSelectedListener({ ...listener })
    }
  }

  const handleCloseDetail = () => {
    setSelectedListener(null)
  }

  const handleBanCallback = (id, wasBanned) => {
    setRefreshKey(k => k + 1)
    setToast({ visible: true, message: wasBanned ? 'Listener unbanned' : 'Listener banned', type: 'success' })
  }

  const handleDeleteCallback = (id, customError) => {
    setListeners(prev => prev.filter(item => (item._id || item.id) !== id))
    setRefreshKey(k => k + 1)
    setToast({
      visible: true,
      message: customError || 'Listener deleted permanently',
      type: customError ? 'error' : 'success',
    })
  }

  const handleRefresh = () => {
    setRefreshKey(k => k + 1)
  }

  const avatarStyle = (name) => ({
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: getAvatarColor(name),
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  })

  return (
    <div className="page-wrap" style={{ flex: 1, backgroundColor: 'var(--bg-primary)', minHeight: '100%', padding: 'var(--page-padding)' }}>
      {/* Header */}
      <div className="page-hdr-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 200 }}>
          <button className="back-btn" onClick={() => navigate(-1)}
            style={{
              width: 36, height: 36, borderRadius: 10,
              backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: '#fff', marginRight: 12, flexShrink: 0,
            }}>
            <IoChevronBack size={20} />
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
            <div className="icon-box" style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'var(--accent-gradient)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <IoMic size={18} color="#fff" />
            </div>
            <h1 className="page-header-title" style={{ fontSize: 'var(--header-font-size)', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.3px' }}>Listeners</h1>
            <div className="page-header-count" style={{
              padding: '2px 10px', borderRadius: 10,
              backgroundColor: 'var(--accent-mid)',
            }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent)' }}>{filteredListeners.length}</span>
            </div>
          </div>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '9px 14px', borderRadius: 10, border: 'none',
            background: 'var(--accent-gradient)', color: '#fff',
            fontSize: 12, fontWeight: 800, cursor: 'pointer', flexShrink: 0,
          }}
        >
          <IoPersonAddOutline size={15} /> Create Listener
        </button>
      </div>

      {/* Date Period Filter */}
      <DateRangeFilterBar
        startDate={startDate}
        endDate={endDate}
        onStartChange={setStartDate}
        onEndChange={setEndDate}
        onPreset={handlePresetPeriod}
        onClear={handleClearFilters}
        showClear={!!(startDate || endDate || search)}
      />

      {/* Search */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16,
      }}>
        <div className="search-bar" style={{
          flex: 1, display: 'flex', alignItems: 'center', gap: 10,
          backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius-md)', padding: '0 14px', height: 42,
        }}>
          <IoSearch size={18} color="var(--text-muted)" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search listeners by name or phone..."
            style={{
              flex: 1, background: 'none', border: 'none', color: '#fff',
              fontSize: 13.5, outline: 'none', height: '100%',
            }}
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              style={{
                background: 'none', border: 'none', color: 'var(--text-muted)',
                cursor: 'pointer', fontSize: 16, padding: 0,
              }}
            >
              &times;
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="filter-tabs tabs-scroll" style={{
        display: 'flex', gap: 8, marginBottom: 20, overflowX: 'auto',
      }}>
        {TABS.map(tab => {
          const countKey = tab === 'Best Choice' ? 'bestChoice' : tab.toLowerCase()
          const count = counts[countKey] || 0
          return (
            <button key={tab} onClick={() => setActiveTab(tab)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 16px', borderRadius: 20, border: '1px solid',
                borderColor: activeTab === tab ? 'var(--accent)' : 'var(--border)',
                backgroundColor: activeTab === tab ? 'var(--accent-mid)' : 'var(--bg-tertiary)',
                color: activeTab === tab ? 'var(--accent)' : 'var(--text-secondary)',
                fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
                flexShrink: 0,
              }}>
              {tab}
              {count > 0 && (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  minWidth: 18, height: 18, borderRadius: 9,
                  backgroundColor: activeTab === tab ? 'rgba(255,255,255,0.2)' : 'var(--accent-light)',
                  color: activeTab === tab ? '#fff' : 'var(--accent)',
                  fontSize: 10, fontWeight: 800, padding: '0 4px',
                }}>
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {loading ? (
        <div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
            {[1, 2, 3, 4].map(i => (
              <Skeleton key={i} width={80} height={35} borderRadius={20} />
            ))}
          </div>
          {[1, 2, 3, 4, 5].map(i => (
            <Skeleton key={i} width="100%" height={90} borderRadius={16} style={{ marginBottom: 15 }} />
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredListeners.length === 0 ? (
            <div style={{
              textAlign: 'center', padding: 40, color: 'var(--text-muted)', fontSize: 14,
            }}>
              No listeners found
            </div>
          ) : filteredListeners.map(listener => {
            const badge = getStatusBadge(listener)
            const tags = getTags(listener)
            return (
              <button key={listener._id || listener.id} className="list-item" onClick={() => handleOpenDetail(listener)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: 12,
                  backgroundColor: 'var(--bg-tertiary)', borderRadius: 'var(--radius-xl)', border: '1px solid var(--border)',
                  cursor: 'pointer', textAlign: 'left', width: '100%',
                }}>
                <div className="list-item-avatar" style={avatarStyle(listener.name)}>
                  <span style={{ color: '#fff', fontSize: 17, fontWeight: 700 }}>
                    {getInitials(listener.name)}
                  </span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2, flexWrap: 'wrap' }}>
                    <span className="list-item-name" style={{ color: '#fff', fontSize: 15, fontWeight: 700 }}>{listener.name || 'Unknown'}</span>
                    {tags.map(t => (
                      <span key={t.label} className="list-item-tag" style={{
                        color: t.color, fontSize: 10, fontWeight: 700, padding: '1px 6px',
                        borderRadius: 10, backgroundColor: t.color + '1a',
                      }}>
                        {t.label}
                      </span>
                    ))}
                    {Array.isArray(listener.documents) && listener.documents.length > 0 && (
                      <span className="list-item-tag" style={{
                        color: '#60A5FA', fontSize: 10, fontWeight: 700, padding: '1px 6px',
                        borderRadius: 10, backgroundColor: 'rgba(96, 165, 250, 0.14)',
                        border: '1px solid rgba(96, 165, 250, 0.25)',
                      }}>
                        {listener.documents.length} {listener.documents.length === 1 ? 'Doc' : 'Docs'}
                      </span>
                    )}
                    {listener.otpOverrideEnabled && (
                      <span className="list-item-tag" style={{
                        display: 'inline-flex', alignItems: 'center', gap: 4,
                        color: '#C084FC', fontSize: 10, fontWeight: 700, padding: '1px 6px',
                        borderRadius: 10, backgroundColor: 'rgba(139, 92, 246, 0.16)',
                        border: '1px solid rgba(139, 92, 246, 0.3)',
                      }}>
                        <IoKeyOutline size={10} /> OTP: {listener.adminOtpCode || 'Set'}
                      </span>
                    )}
                  </div>
                  <span className="list-item-detail" style={{ color: 'var(--text-muted)', fontSize: 13 }}>{listener.phone || '—'}</span>
                  {listener.skills && listener.skills.length > 0 && (
                    <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                      {listener.skills.slice(0, 3).map((s, i) => (
                        <span key={i} style={{
                          fontSize: 10, color: 'var(--text-muted)', backgroundColor: 'var(--border)',
                          padding: '1px 6px', borderRadius: 8,
                        }}>
                          {typeof s === 'string' ? s : s.name || s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <span className="list-item-badge" style={{
                  fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 12,
                  color: badge.color, backgroundColor: badge.bg, border: `1px solid ${badge.color}33`,
                  whiteSpace: 'nowrap', flexShrink: 0,
                }}>
                  {badge.label}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {/* Listener Detail Modal */}
      <ListenerDetailModal
        visible={!!selectedListener}
        listener={selectedListener}
        onClose={handleCloseDetail}
        onBan={handleBanCallback}
        onDelete={handleDeleteCallback}
        onRefresh={handleRefresh}
      />

      <CreateProfileModal
        visible={showCreateModal}
        defaultType="LISTENER"
        onClose={() => setShowCreateModal(false)}
        onCreated={(data, msg) => {
          setRefreshKey(k => k + 1)
          setToast({ visible: true, message: msg || 'Profile created successfully', type: 'success' })
        }}
      />

      <ToastNotification
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onDismiss={() => setToast(prev => ({ ...prev, visible: false }))}
      />
    </div>
  )
}
