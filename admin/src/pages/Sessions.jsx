import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IoCall, IoVideocam, IoChatbubble, IoStar, IoStarOutline,
  IoSearch, IoChevronBack, IoTimeOutline, IoCash,
} from 'react-icons/io5'
import { adminAPI } from '../utils/api'
import { sortByLatest } from '../utils/sortByLatest'
import { Skeleton } from '../components/admin/Skeleton'
import { DateRangeFilterBar } from '../components/admin/DateRangeFilter'

const CALL_TYPES = ['All', 'Audio', 'Video', 'Chat']
const STATUSES = ['Completed', 'Active', 'Cancelled']

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '0 min 0 sec'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s} sec`
  return `${m} min ${s} sec`
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const day = d.getDate()
  const month = months[d.getMonth()]
  const year = d.getFullYear()
  const hours = d.getHours()
  const minutes = d.getMinutes().toString().padStart(2, '0')
  const ampm = hours >= 12 ? 'PM' : 'AM'
  const h12 = hours % 12 || 12
  return `${month} ${day}, ${year} at ${h12}:${minutes} ${ampm}`
}

function StarRating({ stars }) {
  const arr = []
  for (let i = 1; i <= 5; i++) {
    arr.push(
      i <= stars
        ? <IoStar key={i} size={14} color="#FBBF24" />
        : <IoStarOutline key={i} size={14} color="#3F3F46" />
    )
  }
  return <div style={{ display: 'flex', gap: 2, alignItems: 'center' }}>{arr}</div>
}

function CallTypeIcon({ type, size = 14 }) {
  if (type === 'video') return <IoVideocam size={size} />
  if (type === 'chat') return <IoChatbubble size={size} />
  return <IoCall size={size} />
}

function CallTypeBadge({ type, isConverted, initialCallType }) {
  if (isConverted) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 4,
          backgroundColor: 'var(--accent-light)', color: 'var(--accent)',
          borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 700,
        }}>
          <IoCall size={12} /> Audio
        </div>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 800 }}>➔</span>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 4,
          backgroundColor: 'var(--info-light)', color: 'var(--info)',
          borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 700,
        }}>
          <IoVideocam size={12} /> Video
        </div>
        <div style={{
          backgroundColor: 'rgba(167, 139, 250, 0.15)', color: '#A78BFA',
          borderRadius: 6, padding: '2px 6px', fontSize: 10, fontWeight: 800,
          textTransform: 'uppercase', letterSpacing: '0.5px', border: '1px solid rgba(167, 139, 250, 0.3)'
        }}>
          Converted
        </div>
      </div>
    )
  }

  const config = {
    audio: { bg: 'var(--accent-light)', color: 'var(--accent)', label: 'Audio' },
    video: { bg: 'var(--info-light)', color: 'var(--info)', label: 'Video' },
    chat: { bg: 'var(--warning-light)', color: 'var(--warning)', label: 'Chat' },
  }
  const c = config[type] || config.audio
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 5,
      backgroundColor: c.bg, color: c.color,
      borderRadius: 8, padding: '4px 10px', fontSize: 12, fontWeight: 700,
    }}>
      <CallTypeIcon type={type} size={13} />
      {c.label}
    </div>
  )
}

function StatusBadge({ status }) {
  const config = {
    completed: { bg: 'var(--success-light)', color: 'var(--success)' },
    active: { bg: 'var(--info-light)', color: 'var(--info)' },
    cancelled: { bg: 'var(--error-light)', color: 'var(--error)' },
    missed: { bg: 'var(--warning-light)', color: 'var(--warning)' },
  }
  const c = config[status] || config.cancelled
  return (
    <div style={{
      backgroundColor: c.bg, color: c.color,
      borderRadius: 8, padding: '4px 10px', fontSize: 12, fontWeight: 700,
      textTransform: 'capitalize',
    }}>
      {status}
    </div>
  )
}

function ParticipantAvatar({ name, avatar, isDeleted }) {
  const initial = (name?.[0] || '?').toUpperCase()
  return (
    <div className="session-participant-avatar" style={{
      width: 40, height: 40, borderRadius: 20,
      backgroundColor: isDeleted ? '#2A1A1A' : 'var(--border)',
      overflow: 'hidden', flexShrink: 0,
      border: isDeleted ? '2px solid #EF444444' : 'none',
    }}>
      {avatar ? (
        <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <div style={{
          width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: isDeleted ? '#EF4444' : 'var(--text-secondary)', fontSize: 14, fontWeight: 700,
        }}>
          {initial}
        </div>
      )}
    </div>
  )
}

export default function Sessions() {
  const [sessions, setSessions] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [counts, setCounts] = useState({})
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [callType, setCallType] = useState('All')
  const [status, setStatus] = useState('All')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const debounceRef = useRef(null)
  const fetchRef = useRef(null)
  const LIMIT = 10

  const doFetch = useCallback(async (isLoadMore = false) => {
    if (!isLoadMore) setLoading(true)
    else setLoadingMore(true)

    try {
      const currentPage = isLoadMore ? Math.floor(offset / LIMIT) + 1 : 1
      const params = { limit: LIMIT, page: currentPage }
      if (callType !== 'All') params.callType = callType.toLowerCase()
      if (status !== 'All') params.status = status.toLowerCase()
      if (debouncedSearch) params.search = debouncedSearch
      if (startDate) params.startDate = startDate
      if (endDate) params.endDate = endDate

      const res = await adminAPI.getSessions(params)
      const data = res.data || res
      const list = sortByLatest(data.sessions || data.results || data || [], ['startTime', 'createdAt', 'updatedAt'])

      if (isLoadMore) {
        setSessions(prev => sortByLatest([...prev, ...list], ['startTime', 'createdAt', 'updatedAt']))
      } else {
        setSessions(list)
      }

      const total = data.total || data.totalCount || data.count || (Array.isArray(data) ? data.length : list.length)
      setTotalCount(total)
      if (data.counts) setCounts(data.counts)
      setHasMore((isLoadMore ? offset + LIMIT : LIMIT) < total)
    } catch (e) {
      console.error('Failed to fetch sessions:', e)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [callType, status, debouncedSearch, startDate, endDate, offset])

  fetchRef.current = doFetch

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(search)
    }, 400)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [search])

  useEffect(() => {
    setOffset(0)
    setSessions([])
    setHasMore(true)
    setLoading(true)
    fetchRef.current(false)
  }, [callType, status, debouncedSearch, startDate, endDate])

  useEffect(() => {
    if (offset > 0) {
      fetchRef.current(true)
    }
  }, [offset])

  const handleLoadMore = () => {
    setOffset(prev => prev + LIMIT)
  }

  const handleCallTypeChange = (s) => {
    setCallType(s)
    if (s === 'Chat') setStatus('All')
  }

  const handleStatusChange = (s) => {
    setStatus(prev => prev === s ? 'All' : s)
  }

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
    setSearch('')
    setStartDate('')
    setEndDate('')
  }

  const navigate = useNavigate()

  return (
    <div className="page-wrap" style={{ padding: 'var(--page-padding)' }}>
      {/* Header */}
      <div className="page-hdr-row" style={{ display: 'flex', alignItems: 'center', marginBottom: 24 }}>
        <button className="back-btn"
          onClick={() => navigate(-1)}
          style={{
            width: 36, height: 36, borderRadius: 10,
            backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', color: '#fff', marginRight: 12, flexShrink: 0,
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
            <IoCall size={18} color="#fff" />
          </div>
          <h1 className="page-header-title" style={{ fontSize: 'var(--header-font-size)', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.3px' }}>Sessions</h1>
          <div className="page-header-count" style={{
            padding: '2px 10px', borderRadius: 10,
            backgroundColor: 'var(--accent-mid)',
          }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent)' }}>{totalCount}</span>
          </div>
        </div>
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
      <div className="search-bar" style={{
        display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16,
      }}>
        <div style={{
          flex: 1, display: 'flex', alignItems: 'center', gap: 10,
          backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius-md)', padding: '0 14px', height: 42,
        }}>
          <IoSearch size={18} color="var(--text-muted)" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}
            placeholder="Search by caller or listener name..."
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
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
        {/* Call Type Filter Tabs */}
        <div className="filter-tabs tabs-scroll" style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
          {CALL_TYPES.map(ct => {
            const isActive = callType === ct
            return (
              <button
                key={ct}
                onClick={() => handleCallTypeChange(ct)}
                style={{
                  padding: '8px 16px', borderRadius: 20, border: '1px solid',
                  borderColor: isActive ? 'var(--accent)' : 'var(--border)',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
                  backgroundColor: isActive ? 'var(--accent-mid)' : 'var(--bg-tertiary)',
                  color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                  transition: 'all 0.2s',
                }}
              >
                {ct}
              </button>
            )
          })}
        </div>

        {/* Status Filter Tabs */}
        <div className="filter-tabs tabs-scroll" style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
          {STATUSES.filter(s => !(callType === 'Chat' && s === 'Cancelled')).map(s => {
            const isActive = status === s
            const count = counts[s.toLowerCase()] || 0
            return (
              <button
                key={s}
                onClick={() => handleStatusChange(s)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 16px', borderRadius: 20, border: '1px solid',
                  borderColor: isActive ? 'var(--accent)' : 'var(--border)',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
                  backgroundColor: isActive ? 'var(--accent-mid)' : 'var(--bg-tertiary)',
                  color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                  transition: 'all 0.2s',
                }}
              >
                {s}
                {count > 0 && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    minWidth: 18, height: 18, borderRadius: 9,
                    backgroundColor: isActive ? 'rgba(255,255,255,0.2)' : 'var(--accent-light)',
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

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {[1, 2, 3].map(i => (
            <Skeleton key={i} width="100%" height={200} borderRadius={16} />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div style={{
          textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)',
        }}>
          <IoCall size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
          <p style={{ fontSize: 16, fontWeight: 600, margin: '0 0 8px' }}>No sessions found</p>
          <p style={{ fontSize: 13, margin: 0 }}>Try adjusting your filters or search terms</p>
        </div>
      ) : (
        <>
          {sessions.map(session => (
            <div className="session-card"
              key={session.id || session._id}
              style={{
                backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border)',
                borderRadius: 'var(--radius-xl)', padding: 20, marginBottom: 16,
              }}
            >
              {/* Header: type badge + status + date */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CallTypeBadge
                    type={session.callType || session.type}
                    isConverted={session.isConverted}
                    initialCallType={session.initialCallType}
                  />
                  <StatusBadge status={session.status} />
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{formatDate(session.createdAt)}</span>
              </div>

              {/* Participants */}
              <div className="session-participants" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                  <ParticipantAvatar
                    name={session.callerName || session.userName}
                    avatar={session.callerAvatar}
                    isDeleted={session.isCallerDeleted}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div className="session-participant-name" style={{
                      fontSize: 14, fontWeight: 700, color: session.isCallerDeleted ? '#EF4444' : '#fff',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {session.isCallerDeleted ? 'Deleted Caller' : (session.callerName || session.userName || 'Unknown Caller')}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Caller</div>
                  </div>
                </div>
                <div style={{
                  color: '#3F3F46', fontSize: 11, fontWeight: 600,
                  padding: '4px 8px', borderRadius: 8,
                  backgroundColor: 'var(--bg-tertiary)',
                }}>
                  with
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, justifyContent: 'flex-end' }}>
                  <div style={{ textAlign: 'right', minWidth: 0 }}>
                    <div className="session-participant-name" style={{
                      fontSize: 14, fontWeight: 700, color: session.isListenerDeleted ? '#EF4444' : '#fff',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {session.isListenerDeleted ? 'Deleted Listener' : (session.listenerName || 'Unknown Listener')}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Listener</div>
                  </div>
                  <ParticipantAvatar
                    name={session.listenerName}
                    avatar={session.listenerAvatar}
                    isDeleted={session.isListenerDeleted}
                  />
                </div>
              </div>

              {/* Conversion duration breakdown row */}
              {session.isConverted && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                  backgroundColor: 'rgba(167, 139, 250, 0.08)', border: '1px dashed rgba(167, 139, 250, 0.3)',
                  borderRadius: 10, padding: '10px 14px', marginBottom: 12, fontSize: 12,
                }}>
                  <span style={{ fontWeight: 700, color: '#A78BFA' }}>Breakdown:</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent)' }}>
                    <IoCall size={13} />
                    <span>Audio: <strong>{formatDuration(session.audioDuration ? session.audioDuration * 60 : 0)}</strong> ({session.audioCoinsDeducted ?? 0} coins)</span>
                  </div>
                  <span style={{ color: 'var(--border)' }}>•</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--info)' }}>
                    <IoVideocam size={13} />
                    <span>Video: <strong>{formatDuration(session.videoDuration ? session.videoDuration * 60 : 0)}</strong> ({session.videoCoinsDeducted ?? 0} coins)</span>
                  </div>
                </div>
              )}

              {/* Stats row */}
              <div className="session-stats-row" style={{
                display: 'flex', gap: 8, flexWrap: 'wrap',
                padding: '14px 0', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', marginBottom: 12,
              }}>
                <div className="session-stat-item" style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  backgroundColor: 'var(--bg-tertiary)', borderRadius: 8, padding: '8px 12px',
                }}>
                  <IoTimeOutline size={16} color="var(--text-muted)" />
                  <div>
                    <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.3px' }}>Duration</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{formatDuration(session.duration)}</div>
                  </div>
                </div>
                <div className="session-stat-item" style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  backgroundColor: 'var(--bg-tertiary)', borderRadius: 8, padding: '8px 12px',
                }}>
                  <IoCash size={16} color="#FBBF24" />
                  <div>
                    <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.3px' }}>Coins Spent</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>{session.coinsSpent ?? 0}</div>
                  </div>
                </div>
                {session.gifts && session.gifts.length > 0 && (
                  <div className="session-stat-item" style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    backgroundColor: 'var(--bg-tertiary)', borderRadius: 8, padding: '8px 12px',
                  }}>
                    <IoCash size={16} color="#A78BFA" />
                    <div>
                      <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.3px' }}>Gifts</div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>
                        {session.gifts.length} ({session.gifts.reduce((sum, g) => sum + (g.price * g.quantity), 0)})
                      </div>
                    </div>
                  </div>
                )}
              </div>
              {/* Rating */}
              {session.rating && (
                <div style={{
                  backgroundColor: 'var(--bg-tertiary)', borderRadius: 10, padding: '12px 14px', marginBottom: 0,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: session.rating.feedback ? 6 : 0 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Rating:</span>
                    <StarRating stars={session.rating.stars} />
                  </div>
                  {session.rating.feedback && (
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                      &ldquo;{session.rating.feedback}&rdquo;
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}

          {hasMore && (
            <div className="pagination" key="load-more" style={{ textAlign: 'center', padding: '20px 0' }}>
              <button className="load-more-btn"
                onClick={handleLoadMore}
                disabled={loadingMore}
                style={{
                  padding: '12px 40px', borderRadius: 999, border: '1px solid var(--border)',
                  backgroundColor: 'var(--bg-tertiary)', color: '#fff', fontSize: 14, fontWeight: 700,
                  cursor: loadingMore ? 'not-allowed' : 'pointer', opacity: loadingMore ? 0.5 : 1,
                  transition: 'all 0.2s',
                }}
              >
                {loadingMore ? 'Loading...' : 'Load More'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
