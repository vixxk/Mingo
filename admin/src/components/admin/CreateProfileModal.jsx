import { useState, useEffect } from 'react'
import {
  IoClose, IoPersonAddOutline, IoPersonOutline, IoMic,
  IoCheckmarkCircle, IoAlertCircle,
} from 'react-icons/io5'
import { adminAPI } from '../../utils/api'
import OtpOverrideCard, { generateSixDigitOtp } from './OtpOverrideCard'

const LANGUAGE_OPTIONS = [
  'English', 'Hindi', 'Bengali', 'Tamil', 'Telugu',
  'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi', 'Odia', 'Urdu',
]

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  backgroundColor: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  padding: '10px 12px',
  fontSize: 13,
  color: '#fff',
  outline: 'none',
}

const labelStyle = {
  display: 'block',
  fontSize: 11,
  fontWeight: 700,
  color: 'var(--text-secondary)',
  marginBottom: 6,
}

const chipToggleStyle = (active, accent = 'var(--accent)') => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '7px 12px',
  borderRadius: 10,
  border: `1px solid ${active ? accent : 'var(--border)'}`,
  backgroundColor: active ? 'rgba(139, 92, 246, 0.16)' : 'rgba(255,255,255,0.03)',
  color: active ? '#fff' : '#9CA3AF',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
})

const buildInitialForm = (defaultType) => ({
  accountType: defaultType === 'LISTENER' ? 'LISTENER' : 'USER',
  name: '',
  phone: '',
  username: '',
  email: '',
  gender: 'Female',
  dob: '',
  language: 'English',
  coins: '0',
  interestsText: '',
  otpOverrideEnabled: true,
  adminOtpCode: generateSixDigitOtp(),
  // Listener fields
  displayName: '',
  status: 'approved',
  verified: true,
  bestChoice: false,
  audioEnabled: true,
  videoEnabled: false,
  chatEnabled: true,
  hookline: '',
  languagesText: 'Hindi, English',
  expertiseText: '',
  bio: '',
})

export default function CreateProfileModal({
  visible,
  defaultType = 'USER',
  onClose,
  onCreated,
}) {
  const [form, setForm] = useState(() => buildInitialForm(defaultType))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (visible) {
      setForm(buildInitialForm(defaultType))
      setError('')
      setSubmitting(false)
    }
  }, [visible, defaultType])

  if (!visible) return null

  const updateField = (key, value) => {
    setError('')
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const isListener = form.accountType === 'LISTENER'

  const parseCsv = (str) =>
    String(str || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return

    const cleanName = form.name.trim()
    const cleanPhone = form.phone.replace(/\D/g, '')

    if (!cleanName) {
      setError('Full name is required')
      return
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError('Valid 10-digit mobile number is required')
      return
    }
    if (form.otpOverrideEnabled && !/^\d{6}$/.test(form.adminOtpCode.trim())) {
      setError('Preset Admin OTP must be exactly 6 digits when OTP Overwrite is enabled')
      return
    }

    const payload = {
      accountType: form.accountType,
      name: cleanName,
      phone: cleanPhone,
      gender: form.gender,
      language: form.language || 'English',
      coins: Math.max(0, parseInt(form.coins, 10) || 0),
      otpOverrideEnabled: form.otpOverrideEnabled,
      adminOtpCode: form.otpOverrideEnabled ? form.adminOtpCode.trim() : null,
    }

    if (form.username.trim()) payload.username = form.username.trim()
    if (form.email.trim()) payload.email = form.email.trim()
    if (form.dob) payload.dob = form.dob

    const interests = parseCsv(form.interestsText)
    if (interests.length > 0) payload.interests = interests

    if (isListener) {
      payload.displayName = form.displayName.trim() || cleanName
      payload.status = form.status
      payload.verified = form.verified
      payload.bestChoice = form.bestChoice
      payload.audioEnabled = form.audioEnabled
      payload.videoEnabled = form.videoEnabled
      payload.chatEnabled = form.chatEnabled
      if (form.hookline.trim()) payload.hookline = form.hookline.trim()
      if (form.bio.trim()) payload.bio = form.bio.trim()
      const langs = parseCsv(form.languagesText)
      if (langs.length > 0) payload.languages = langs
      const skills = parseCsv(form.expertiseText)
      if (skills.length > 0) payload.expertiseTags = skills
    }

    setSubmitting(true)
    setError('')
    try {
      const res = await adminAPI.createAccount(payload)
      onCreated?.(res?.data, res?.message || `${isListener ? 'Listener' : 'User'} profile created`)
      onClose?.()
    } catch (err) {
      setError(err?.message || 'Failed to create profile')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="modal-overlay"
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.85)',
        zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '20px', overflowY: 'auto',
      }}
      onClick={onClose}
    >
      <div
        className="modal-content"
        style={{
          width: '100%', maxWidth: 680,
          backgroundColor: 'var(--bg-secondary)', borderRadius: 16,
          padding: 'var(--card-padding, 24px)', border: '1px solid var(--border)',
          maxHeight: '90vh', overflowY: 'auto',
          boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 12, paddingBottom: 16, borderBottom: '1px solid var(--border)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 12,
              background: 'var(--accent-gradient)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}>
              <IoPersonAddOutline size={20} color="#fff" />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#fff' }}>
                Create {isListener ? 'Listener' : 'User'} Profile
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                Create an account directly from Admin with optional OTP Overwrite
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{
              width: 34, height: 34, borderRadius: 10,
              backgroundColor: 'rgba(255,255,255,0.06)',
              border: '1px solid var(--border)',
              color: '#9CA3AF', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <IoClose size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Account Type Segmented Selector */}
          <div>
            <span style={labelStyle}>Profile Type</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {[
                { key: 'USER', label: 'Regular User', icon: IoPersonOutline },
                { key: 'LISTENER', label: 'Listener Profile', icon: IoMic },
              ].map((item) => {
                const Icon = item.icon
                const active = form.accountType === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => updateField('accountType', item.key)}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      padding: '11px 12px', borderRadius: 12,
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                      background: active ? 'rgba(139, 92, 246, 0.16)' : 'rgba(255,255,255,0.03)',
                      color: active ? '#fff' : '#9CA3AF',
                      fontSize: 13, fontWeight: 700, cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                  >
                    <Icon size={16} color={active ? '#C084FC' : '#9CA3AF'} />
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Core Identity */}
          <div className="grid-2-mobile" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={labelStyle}>Full Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="e.g. Aarav Sharma"
                style={inputStyle}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Mobile Number (10 digits) *</label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="e.g. 9876543210"
                style={inputStyle}
                required
              />
            </div>

            <div>
              <label style={labelStyle}>Username (Optional)</label>
              <input
                type="text"
                value={form.username}
                onChange={(e) => updateField('username', e.target.value)}
                placeholder="e.g. aarav_s"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Email (Optional)</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="e.g. aarav@example.com"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Gender</label>
              <select
                value={form.gender}
                onChange={(e) => updateField('gender', e.target.value)}
                style={inputStyle}
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label style={labelStyle}>Date of Birth (Optional, 18+)</label>
              <input
                type="date"
                value={form.dob}
                onChange={(e) => updateField('dob', e.target.value)}
                style={{ ...inputStyle, colorScheme: 'dark' }}
              />
            </div>

            <div>
              <label style={labelStyle}>App Language</label>
              <select
                value={form.language}
                onChange={(e) => updateField('language', e.target.value)}
                style={inputStyle}
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>{lang}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Initial Coins</label>
              <input
                type="number"
                min="0"
                value={form.coins}
                onChange={(e) => updateField('coins', e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>

          <div>
            <label style={labelStyle}>Interests (Comma-separated, Optional)</label>
            <input
              type="text"
              value={form.interestsText}
              onChange={(e) => updateField('interestsText', e.target.value)}
              placeholder="e.g. Music, Travel, Psychology"
              style={inputStyle}
            />
          </div>

          {/* OTP Overwrite Section */}
          <OtpOverrideCard
            mode="controlled"
            enabled={form.otpOverrideEnabled}
            otpCode={form.adminOtpCode}
            onEnabledChange={(val) => updateField('otpOverrideEnabled', val)}
            onOtpCodeChange={(code) => updateField('adminOtpCode', code)}
            disabled={submitting}
          />

          {/* Listener-Specific Section */}
          {isListener && (
            <div style={{
              backgroundColor: 'rgba(255,255,255,0.03)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <IoMic size={16} color="#C084FC" />
                <span style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                  Listener Profile Details
                </span>
              </div>

              <div className="grid-2-mobile" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Display Name</label>
                  <input
                    type="text"
                    value={form.displayName}
                    onChange={(e) => updateField('displayName', e.target.value)}
                    placeholder="Defaults to Full Name"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Approval Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => updateField('status', e.target.value)}
                    style={inputStyle}
                  >
                    <option value="approved">Approved</option>
                    <option value="pending">Pending Review</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Spoken Languages (Comma-separated)</label>
                  <input
                    type="text"
                    value={form.languagesText}
                    onChange={(e) => updateField('languagesText', e.target.value)}
                    placeholder="e.g. Hindi, English"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Expertise Tags (Comma-separated)</label>
                  <input
                    type="text"
                    value={form.expertiseText}
                    onChange={(e) => updateField('expertiseText', e.target.value)}
                    placeholder="e.g. Relationships, Career"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label style={labelStyle}>Hookline / Tagline</label>
                <input
                  type="text"
                  value={form.hookline}
                  onChange={(e) => updateField('hookline', e.target.value)}
                  placeholder="Short tagline shown on listener card"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Bio</label>
                <textarea
                  rows={2}
                  value={form.bio}
                  onChange={(e) => updateField('bio', e.target.value)}
                  placeholder="Brief listener introduction..."
                  style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>

              <div>
                <span style={labelStyle}>Permissions & Badges</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    { key: 'verified', label: 'Verified Badge', color: '#34D399' },
                    { key: 'bestChoice', label: 'Best Choice', color: '#FBBF24' },
                    { key: 'audioEnabled', label: 'Audio Calls', color: '#A855F7' },
                    { key: 'videoEnabled', label: 'Video Calls', color: '#EC4899' },
                    { key: 'chatEnabled', label: 'Chat Enabled', color: '#60A5FA' },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => updateField(item.key, !form[item.key])}
                      style={chipToggleStyle(form[item.key], item.color)}
                    >
                      <IoCheckmarkCircle size={14} color={form[item.key] ? item.color : '#6B7280'} />
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 12px', borderRadius: 10,
              backgroundColor: 'rgba(248, 113, 113, 0.12)',
              border: '1px solid rgba(248, 113, 113, 0.35)',
              color: '#F87171', fontSize: 12, fontWeight: 600,
            }}>
              <IoAlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="stack-mobile" style={{
            display: 'flex', justifyContent: 'flex-end', gap: 10,
            paddingTop: 10, borderTop: '1px solid var(--border)',
          }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="full-width-mobile"
              style={{
                padding: '11px 18px', borderRadius: 12,
                backgroundColor: 'rgba(255,255,255,0.06)',
                border: '1px solid var(--border)',
                color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="full-width-mobile"
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                padding: '11px 20px', borderRadius: 12,
                background: 'var(--accent-gradient)',
                border: 'none', color: '#fff', fontSize: 13, fontWeight: 800,
                cursor: submitting ? 'not-allowed' : 'pointer',
                opacity: submitting ? 0.65 : 1,
              }}
            >
              <IoPersonAddOutline size={16} />
              {submitting ? 'Creating Profile...' : `Create ${isListener ? 'Listener' : 'User'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

