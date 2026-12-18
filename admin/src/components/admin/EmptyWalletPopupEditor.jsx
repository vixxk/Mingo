import {
  IoCall, IoVideocam, IoWalletOutline, IoClose, IoRefresh, IoSaveOutline,
} from 'react-icons/io5'

export const DEFAULT_EMPTY_WALLET_SIMULATION = {
  enabled: true,
  firstLoginOnly: false,
  delaySeconds: 4,
  cooldownMinutes: 0,
  callType: 'audio',
  callerName: '',
  callerAvatarIndex: 2,
  popupTitle: 'Oops! Low Balance',
  popupMessage: "You don't have enough coins for this call. Recharge ₹49 and get benefits worth ₹59.",
  offerCoins: 75,
  rechargeAmount: 49,
  benefitAmount: 59,
  ctaText: 'Recharge ₹49 Now',
}

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '11px 14px',
  borderRadius: 12,
  backgroundColor: 'var(--bg-tertiary)',
  border: '1px solid var(--border)',
  color: '#fff',
  fontSize: 13.5,
  outline: 'none',
}

const labelStyle = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--text-secondary)',
  marginBottom: 6,
}

const secondaryResetBtnStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 7,
  padding: '10px 16px',
  borderRadius: 12,
  border: '1px solid var(--border)',
  backgroundColor: 'var(--bg-tertiary)',
  color: 'var(--text-secondary)',
  fontSize: 13,
  fontWeight: 600,
}

function ToggleRow({ title, description, checked, onChange, disabled }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      padding: '12px 14px',
      borderRadius: 14,
      backgroundColor: 'var(--bg-tertiary)',
      border: '1px solid var(--border)',
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: '#fff', marginBottom: 2 }}>{title}</div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>{description}</div>
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        disabled={disabled}
        style={{
          width: 48,
          height: 27,
          borderRadius: 999,
          padding: 3,
          border: 'none',
          backgroundColor: checked ? '#8B5CF6' : 'rgba(255,255,255,0.12)',
          cursor: disabled ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: checked ? 'flex-end' : 'flex-start',
          transition: 'all 0.2s ease',
          flexShrink: 0,
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <span style={{
          width: 21,
          height: 21,
          borderRadius: '50%',
          backgroundColor: '#fff',
          boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
        }} />
      </button>
    </div>
  )
}

export default function EmptyWalletPopupEditor({
  value,
  onChange,
  loading = false,
  saving = false,
  onSave,
  onResetClick,
}) {
  const sim = { ...DEFAULT_EMPTY_WALLET_SIMULATION, ...(value || {}) }

  const previewTitle = String(sim.popupTitle || '').trim() || 'Oops! Low Balance'
  const previewCoins = Number(sim.offerCoins) > 0 ? Math.round(Number(sim.offerCoins)) : 75
  const previewPrice = Number(sim.rechargeAmount) > 0 ? Number(sim.rechargeAmount) : 49
  const previewBenefit = Number(sim.benefitAmount) > 0 ? Number(sim.benefitAmount) : 59
  const previewMessage =
    String(sim.popupMessage || '').trim() ||
    `You don't have enough coins for this call. Recharge ₹${previewPrice} and get benefits worth ₹${previewBenefit}.`
  const previewCta = String(sim.ctaText || '').trim() || `Recharge ₹${previewPrice} Now`
  const saveAmount = previewBenefit > previewPrice ? previewBenefit - previewPrice : 0

  return (
    <form
      onSubmit={onSave}
      style={{
        backgroundColor: 'var(--bg-secondary)',
        borderRadius: 'var(--radius-xl)',
        border: '1px solid var(--border)',
        padding: 'var(--card-padding)',
        marginBottom: 'var(--section-gap)',
      }}
    >
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 11,
        marginBottom: 16,
      }}>
        <div style={{
          width: 38,
          height: 38,
          borderRadius: 11,
          backgroundColor: 'rgba(220, 38, 38, 0.14)',
          border: '1px solid rgba(220, 38, 38, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
          <IoCall size={19} color="#F87171" />
        </div>
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: '#fff', margin: 0 }}>
            Empty Wallet Call &amp; Low Balance Pop-up
          </h3>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '2px 0 0', lineHeight: 1.4 }}>
            Simulates an incoming call for 0-coin users; accepting opens this pop-up and launches direct Google Play checkout (hidden from Recharge page).
          </p>
        </div>
      </div>

      {/* Responsive 2-column Editor + Live Pop-up Preview */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
        gap: 18,
        alignItems: 'start',
      }}>
        {/* Controls Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',
            gap: 10,
          }}>
            <ToggleRow
              title="Enable 0-Coin Simulation"
              description="Trigger incoming call experience when wallet has 0 coins"
              checked={sim.enabled}
              onChange={(val) => onChange({ ...sim, enabled: val })}
              disabled={loading || saving}
            />
            <ToggleRow
              title="First Login Only"
              description="Play once per user (off = trigger after every login with 0 balance)"
              checked={sim.firstLoginOnly}
              onChange={(val) => onChange({ ...sim, firstLoginOnly: val })}
              disabled={loading || saving || !sim.enabled}
            />
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: 10,
          }}>
            <div>
              <label style={labelStyle}>Simulated Call Type</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {[
                  { key: 'audio', label: 'Audio', icon: IoCall },
                  { key: 'video', label: 'Video', icon: IoVideocam },
                ].map((opt) => {
                  const IconComp = opt.icon
                  const active = sim.callType === opt.key
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onChange({ ...sim, callType: opt.key })}
                      disabled={loading || saving}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '10px 10px',
                        borderRadius: 11,
                        border: active ? '1px solid rgba(139, 92, 246, 0.55)' : '1px solid var(--border)',
                        backgroundColor: active ? 'rgba(139, 92, 246, 0.14)' : 'var(--bg-tertiary)',
                        color: active ? '#fff' : 'var(--text-muted)',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <IconComp size={14} />
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label style={labelStyle}>Delay After Open (Sec)</label>
              <input
                type="number"
                min="1"
                max="60"
                value={sim.delaySeconds}
                onChange={(e) => onChange({ ...sim, delaySeconds: e.target.value })}
                style={inputStyle}
                disabled={loading || saving}
              />
            </div>

            <div>
              <label style={labelStyle}>Cooldown (Minutes, 0 = Every)</label>
              <input
                type="number"
                min="0"
                value={sim.cooldownMinutes}
                onChange={(e) => onChange({ ...sim, cooldownMinutes: e.target.value })}
                style={inputStyle}
                disabled={loading || saving || sim.firstLoginOnly}
              />
            </div>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 10,
          }}>
            <div>
              <label style={labelStyle}>Caller Name Override (Blank = Sample)</label>
              <input
                type="text"
                maxLength={80}
                placeholder="e.g. Riya Sen"
                value={sim.callerName || ''}
                onChange={(e) => onChange({ ...sim, callerName: e.target.value })}
                style={inputStyle}
                disabled={loading || saving}
              />
            </div>

            <div>
              <label style={labelStyle}>Caller Avatar Index (0-49)</label>
              <input
                type="number"
                min="0"
                max="49"
                value={sim.callerAvatarIndex}
                onChange={(e) => onChange({ ...sim, callerAvatarIndex: e.target.value })}
                style={inputStyle}
                disabled={loading || saving}
              />
            </div>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))',
            gap: 10,
          }}>
            <div>
              <label style={labelStyle}>Offer Coins Credited</label>
              <input
                type="number"
                min="1"
                value={sim.offerCoins ?? 75}
                onChange={(e) => onChange({ ...sim, offerCoins: e.target.value })}
                style={inputStyle}
                disabled={loading || saving}
              />
            </div>

            <div>
              <label style={labelStyle}>Offer Price (₹)</label>
              <input
                type="number"
                min="1"
                value={sim.rechargeAmount}
                onChange={(e) => onChange({ ...sim, rechargeAmount: e.target.value })}
                style={inputStyle}
                disabled={loading || saving}
              />
            </div>

            <div>
              <label style={labelStyle}>Crossed-out Benefit (₹)</label>
              <input
                type="number"
                min="1"
                value={sim.benefitAmount}
                onChange={(e) => onChange({ ...sim, benefitAmount: e.target.value })}
                style={inputStyle}
                disabled={loading || saving}
              />
            </div>
          </div>

          <div style={{ fontSize: 11, color: '#34D399' }}>
            Play Store Direct Checkout SKU: <strong>mingo_coins_75</strong> (Pop-up Only · synced automatically with pack #14)
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
            gap: 10,
          }}>
            <div>
              <label style={labelStyle}>Pop-up Title</label>
              <input
                type="text"
                maxLength={100}
                value={sim.popupTitle || ''}
                onChange={(e) => onChange({ ...sim, popupTitle: e.target.value })}
                placeholder="Oops! Low Balance"
                style={inputStyle}
                disabled={loading || saving}
              />
            </div>

            <div>
              <label style={labelStyle}>CTA Button Text</label>
              <input
                type="text"
                maxLength={60}
                value={sim.ctaText || ''}
                onChange={(e) => onChange({ ...sim, ctaText: e.target.value })}
                placeholder="Recharge ₹49 Now"
                style={inputStyle}
                disabled={loading || saving}
              />
            </div>
          </div>

          <div>
            <label style={labelStyle}>Pop-up Message</label>
            <textarea
              rows={2}
              maxLength={240}
              value={sim.popupMessage || ''}
              onChange={(e) => onChange({ ...sim, popupMessage: e.target.value })}
              placeholder="You don't have enough coins for this call. Recharge ₹49 and get benefits worth ₹59."
              style={{ ...inputStyle, resize: 'vertical', minHeight: 58, fontFamily: 'inherit' }}
              disabled={loading || saving}
            />
          </div>
        </div>

        {/* Live Mobile Pop-up Preview Column */}
        <div>
          <label style={labelStyle}>Live Mobile Pop-up Preview</label>
          <div style={{
            borderRadius: 24,
            padding: '22px 20px 20px',
            background: 'linear-gradient(180deg, #1C0505 0%, #0F0A0A 55%, #080202 100%)',
            border: '1px solid #3B0000',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            position: 'relative',
            boxShadow: '0 20px 45px rgba(0,0,0,0.45)',
          }}>
            {/* Handle bar */}
            <div style={{
              width: 44,
              height: 4,
              borderRadius: 2,
              backgroundColor: 'rgba(255,0,0,0.18)',
              marginBottom: 14,
            }} />

            {/* Close pill */}
            <div style={{
              position: 'absolute',
              top: 14,
              right: 14,
              width: 28,
              height: 28,
              borderRadius: '50%',
              backgroundColor: 'rgba(255,0,0,0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'rgba(255,255,255,0.6)',
            }}>
              <IoClose size={15} />
            </div>

            {/* Pulsing Crimson Wallet Icon Circle */}
            <div style={{
              width: 62,
              height: 62,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #DC2626, #991B1B)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 22px rgba(220, 38, 38, 0.5)',
              marginBottom: 12,
            }}>
              <IoWalletOutline size={28} color="#fff" />
            </div>

            {/* 0 Coins Pill */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 12px',
              borderRadius: 999,
              background: 'linear-gradient(180deg, rgba(220,38,38,0.22), rgba(220,38,38,0.06))',
              border: '1px solid rgba(220,38,38,0.35)',
              marginBottom: 12,
            }}>
              <span style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #FBBF24, #D97706)',
                display: 'inline-block',
              }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>0</span>
            </div>

            {/* Title */}
            <div style={{
              fontSize: 20,
              fontWeight: 800,
              color: '#fff',
              textAlign: 'center',
              marginBottom: 6,
              letterSpacing: -0.2,
            }}>
              {previewTitle}
            </div>

            {/* Subtitle Message */}
            <div style={{
              fontSize: 12.5,
              color: '#D1D5DB',
              textAlign: 'center',
              lineHeight: 1.45,
              marginBottom: 14,
              maxWidth: 320,
            }}>
              {previewMessage}
            </div>

            {/* Deal Card */}
            <div style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '12px 14px',
              borderRadius: 16,
              backgroundColor: 'rgba(220,38,38,0.1)',
              border: '1px solid rgba(220,38,38,0.28)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 14,
            }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 10px',
                borderRadius: 999,
                backgroundColor: 'rgba(220,38,38,0.2)',
                border: '1px solid rgba(248,113,113,0.35)',
              }}>
                <span style={{
                  width: 13,
                  height: 13,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #FBBF24, #D97706)',
                  display: 'inline-block',
                }} />
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>
                  {previewCoins} Coins
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginLeft: 'auto' }}>
                {saveAmount > 0 && (
                  <span style={{
                    fontSize: 13,
                    color: '#9CA3AF',
                    textDecoration: 'line-through',
                  }}>
                    ₹{previewBenefit}
                  </span>
                )}
                <span style={{ fontSize: 18, fontWeight: 800, color: '#fff' }}>
                  ₹{previewPrice}
                </span>
                {saveAmount > 0 && (
                  <span style={{
                    padding: '3px 7px',
                    borderRadius: 6,
                    backgroundColor: 'rgba(34,197,94,0.18)',
                    border: '1px solid rgba(34,197,94,0.4)',
                    color: '#4ADE80',
                    fontSize: 11,
                    fontWeight: 700,
                  }}>
                    Save ₹{saveAmount}
                  </span>
                )}
              </div>
            </div>

            {/* CTA Button */}
            <div style={{
              width: '100%',
              padding: '12px 18px',
              borderRadius: 999,
              background: 'linear-gradient(90deg, #DC2626, #991B1B, #7F1D1D)',
              color: '#fff',
              fontWeight: 700,
              fontSize: 14,
              textAlign: 'center',
              boxShadow: '0 8px 20px rgba(220, 38, 38, 0.35)',
              boxSizing: 'border-box',
            }}>
              {previewCta}
            </div>
          </div>

          {/* Call Flow Summary */}
          <div style={{
            marginTop: 10,
            padding: '9px 12px',
            borderRadius: 12,
            backgroundColor: 'rgba(139, 92, 246, 0.08)',
            border: '1px solid rgba(139, 92, 246, 0.2)',
            fontSize: 11.5,
            color: 'var(--text-secondary)',
            lineHeight: 1.45,
          }}>
            <strong style={{ color: '#C084FC' }}>Flow:</strong>{' '}
            {sim.enabled ? 'Enabled' : 'Disabled'} ·{' '}
            {sim.callType === 'video' ? 'Video Call' : 'Audio Call'} from{' '}
            <strong style={{ color: '#fff' }}>{sim.callerName?.trim() || 'Enabled Sample Profile'}</strong>{' '}
            after {Number(sim.delaySeconds) || 4}s → tap CTA opens Google Play (<strong style={{ color: '#34D399' }}>mingo_coins_75</strong>) directly.
          </div>
        </div>
      </div>

      {/* Footer Action Bar */}
      <div style={{
        marginTop: 16,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
      }}>
        <button
          type="button"
          onClick={onResetClick}
          disabled={loading || saving}
          style={{
            ...secondaryResetBtnStyle,
            cursor: loading || saving ? 'not-allowed' : 'pointer',
            opacity: loading || saving ? 0.6 : 1,
          }}
        >
          <IoRefresh size={16} />
          <span>Reset to Default</span>
        </button>

        <button
          type="submit"
          disabled={loading || saving}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '11px 20px',
            borderRadius: 12,
            border: 'none',
            background: 'linear-gradient(135deg, #8B5CF6, #F59E0B)',
            color: '#fff',
            fontSize: 13.5,
            fontWeight: 700,
            cursor: loading || saving ? 'not-allowed' : 'pointer',
            opacity: loading || saving ? 0.65 : 1,
          }}
        >
          <IoSaveOutline size={17} />
          <span>{saving ? 'Saving...' : 'Save Empty Wallet Settings'}</span>
        </button>
      </div>
    </form>
  )
}
