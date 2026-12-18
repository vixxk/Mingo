import { useState, useEffect } from 'react'
import { IoKeyOutline, IoRefresh, IoEyeOutline, IoEyeOffOutline, IoCheckmarkCircle } from 'react-icons/io5'
import { adminAPI } from '../../utils/api'

export function generateSixDigitOtp() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

export default function OtpOverrideCard({
  mode = 'controlled', // 'controlled' | 'edit'
  enabled = false,
  otpCode = '',
  onEnabledChange,
  onOtpCodeChange,
  accountId,
  initialEnabled = false,
  initialOtpCode = '',
  onSaved,
  onError,
  disabled = false,
  error = '',
}) {
  const isEditMode = mode === 'edit'

  const [localEnabled, setLocalEnabled] = useState(Boolean(initialEnabled))
  const [localOtpCode, setLocalOtpCode] = useState(initialOtpCode || '')
  const [saving, setSaving] = useState(false)
  const [revealed, setRevealed] = useState(true)
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    if (isEditMode) {
      setLocalEnabled(Boolean(initialEnabled))
      setLocalOtpCode(initialOtpCode || '')
      setLocalError('')
    }
  }, [isEditMode, accountId, initialEnabled, initialOtpCode])

  const currentEnabled = isEditMode ? localEnabled : Boolean(enabled)
  const currentOtp = isEditMode ? localOtpCode : (otpCode || '')
  const activeError = isEditMode ? localError : error

  const hasChanges = isEditMode && (
    currentEnabled !== Boolean(initialEnabled) ||
    (currentEnabled && currentOtp.trim() !== String(initialOtpCode || '').trim())
  )

  const handleToggle = () => {
    if (disabled || saving) return
    const next = !currentEnabled
    setLocalError('')
    if (isEditMode) {
      setLocalEnabled(next)
      if (next && !/^\d{6}$/.test(localOtpCode.trim())) {
        setLocalOtpCode(generateSixDigitOtp())
      }
    } else {
      onEnabledChange?.(next)
      if (next && !/^\d{6}$/.test(String(otpCode || '').trim())) {
        onOtpCodeChange?.(generateSixDigitOtp())
      }
    }
  }

  const handleOtpInput = (raw) => {
    const digitsOnly = String(raw || '').replace(/\D/g, '').slice(0, 6)
    setLocalError('')
    if (isEditMode) {
      setLocalOtpCode(digitsOnly)
    } else {
      onOtpCodeChange?.(digitsOnly)
    }
  }

  const handleGenerate = () => {
    if (disabled || saving) return
    const generated = generateSixDigitOtp()
    setLocalError('')
    if (isEditMode) {
      setLocalOtpCode(generated)
    } else {
      onOtpCodeChange?.(generated)
    }
  }

  const handleSave = async () => {
    if (!isEditMode || !accountId || saving) return
    const cleanOtp = currentOtp.trim()
    if (currentEnabled && !/^\d{6}$/.test(cleanOtp)) {
      const msg = 'Admin OTP must be exactly 6 digits'
      setLocalError(msg)
      onError?.(msg)
      return
    }
    setSaving(true)
    setLocalError('')
    try {
      const res = await adminAPI.updateAccountOtpOverride(accountId, {
        otpOverrideEnabled: currentEnabled,
        adminOtpCode: currentEnabled ? cleanOtp : null,
      })
      const payload = res?.data || {
        otpOverrideEnabled: currentEnabled,
        adminOtpCode: currentEnabled ? cleanOtp : null,
      }
      onSaved?.(payload, res?.message)
    } catch (err) {
      const msg = err?.message || 'Failed to update OTP overwrite'
      setLocalError(msg)
      onError?.(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{
      backgroundColor: currentEnabled ? 'rgba(139, 92, 246, 0.08)' : 'rgba(255, 255, 255, 0.03)',
      border: `1px solid ${currentEnabled ? 'rgba(139, 92, 246, 0.35)' : 'var(--border)'}`,
      borderRadius: 12,
      padding: 14,
      transition: 'border-color 0.2s, background-color 0.2s',
    }}>
      {/* Header + Toggle */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
          <div style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            backgroundColor: currentEnabled ? 'rgba(139, 92, 246, 0.2)' : 'rgba(255, 255, 255, 0.06)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <IoKeyOutline size={16} color={currentEnabled ? '#C084FC' : '#9CA3AF'} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>
                OTP Overwrite
              </span>
              <span style={{
                fontSize: 10,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 999,
                backgroundColor: currentEnabled ? 'rgba(52, 211, 153, 0.14)' : 'rgba(156, 163, 175, 0.14)',
                color: currentEnabled ? '#34D399' : '#9CA3AF',
              }}>
                {currentEnabled ? 'Static Admin OTP' : 'SMS OTP'}
              </span>
            </div>
            <p style={{
              fontSize: 11,
              color: 'var(--text-secondary)',
              margin: '3px 0 0',
              lineHeight: 1.4,
            }}>
              {currentEnabled
                ? 'SMS OTP will not be sent. Login accepts only this preset 6-digit OTP.'
                : 'Enable to skip SMS delivery and require a fixed 6-digit OTP set by Admin.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={currentEnabled}
          aria-label="Toggle OTP Overwrite"
          onClick={handleToggle}
          disabled={disabled || saving}
          style={{
            width: 44,
            height: 24,
            borderRadius: 12,
            border: 'none',
            padding: 2,
            cursor: disabled || saving ? 'not-allowed' : 'pointer',
            background: currentEnabled ? 'var(--accent)' : '#333',
            display: 'flex',
            alignItems: 'center',
            justifyContent: currentEnabled ? 'flex-end' : 'flex-start',
            transition: 'background 0.2s',
            flexShrink: 0,
          }}
        >
          <span style={{
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: '#fff',
            boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
          }} />
        </button>
      </div>

      {/* Preset 6-Digit OTP Controls */}
      {currentEnabled && (
        <div style={{ marginTop: 12 }}>
          <label style={{
            display: 'block',
            fontSize: 11,
            fontWeight: 700,
            color: 'var(--text-secondary)',
            marginBottom: 6,
          }}>
            Preset 6-Digit Login OTP
          </label>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}>
            <div style={{ position: 'relative', flex: '1 1 160px', minWidth: 140 }}>
              <input
                type={revealed ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={6}
                value={currentOtp}
                onChange={(e) => handleOtpInput(e.target.value)}
                disabled={disabled || saving}
                placeholder="e.g. 482910"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  backgroundColor: 'var(--bg-primary)',
                  border: `1px solid ${activeError ? 'rgba(248, 113, 113, 0.7)' : 'var(--border)'}`,
                  borderRadius: 10,
                  padding: '9px 36px 9px 12px',
                  fontSize: 15,
                  fontWeight: 700,
                  letterSpacing: '0.2em',
                  color: '#fff',
                  outline: 'none',
                  fontFamily: 'monospace',
                }}
              />
              <button
                type="button"
                onClick={() => setRevealed((v) => !v)}
                aria-label={revealed ? 'Hide OTP' : 'Show OTP'}
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  color: '#9CA3AF',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {revealed ? <IoEyeOffOutline size={16} /> : <IoEyeOutline size={16} />}
              </button>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={disabled || saving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                padding: '9px 12px',
                borderRadius: 10,
                backgroundColor: 'rgba(139, 92, 246, 0.14)',
                border: '1px solid rgba(139, 92, 246, 0.35)',
                color: '#C084FC',
                fontSize: 12,
                fontWeight: 700,
                cursor: disabled || saving ? 'not-allowed' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <IoRefresh size={14} /> Generate
            </button>
          </div>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 6,
            gap: 8,
            flexWrap: 'wrap',
          }}>
            <span style={{
              fontSize: 11,
              color: /^\d{6}$/.test(currentOtp) ? '#34D399' : '#9CA3AF',
              fontWeight: 600,
            }}>
              {/^\d{6}$/.test(currentOtp) ? 'Valid 6-digit OTP ready' : `${currentOtp.length}/6 digits entered`}
            </span>
          </div>
        </div>
      )}

      {activeError && (
        <div style={{
          marginTop: 8,
          fontSize: 12,
          fontWeight: 600,
          color: '#F87171',
        }}>
          {activeError}
        </div>
      )}

      {isEditMode && hasChanges && (
        <div style={{
          marginTop: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          paddingTop: 10,
          borderTop: '1px solid rgba(255,255,255,0.08)',
        }}>
          <span style={{ fontSize: 11, color: '#FBBF24', fontWeight: 600 }}>
            {currentEnabled ? 'Save to activate this 6-digit OTP' : 'Save to restore standard SMS OTP'}
          </span>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 10,
              border: 'none',
              background: 'var(--accent-gradient)',
              color: '#fff',
              fontSize: 12,
              fontWeight: 800,
              cursor: saving ? 'not-allowed' : 'pointer',
              opacity: saving ? 0.65 : 1,
            }}
          >
            <IoCheckmarkCircle size={15} />
            {saving ? 'Saving...' : 'Save OTP Settings'}
          </button>
        </div>
      )}
    </div>
  )
}

