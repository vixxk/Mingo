import { useState, useEffect } from 'react'
import {
  IoClose, IoWalletOutline, IoCashOutline, IoShieldCheckmark,
  IoAlertCircle, IoArrowForward, IoCheckmarkCircle,
} from 'react-icons/io5'
import { adminAPI } from '../../utils/api'

const formatAmount = (balanceType, value) => {
  const num = Number(value) || 0
  if (balanceType === 'earnings') {
    return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: num % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`
  }
  return `🪙 ${Math.round(num).toLocaleString('en-IN')}`
}

export default function BalanceEditModal({
  visible,
  account,
  initialBalanceType = 'coins',
  onClose,
  onSuccess,
}) {
  const isListener = account?.role === 'LISTENER' || account?.isListener
  const resolvedInitialType = isListener && initialBalanceType === 'earnings' ? 'earnings' : 'coins'

  const [balanceType, setBalanceType] = useState(resolvedInitialType)
  const [operation, setOperation] = useState('add') // 'set' | 'add' | 'deduct'
  const [amountInput, setAmountInput] = useState('')
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')

  // Separate confirmation popup state
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  useEffect(() => {
    if (visible && account) {
      const nextType = (account.role === 'LISTENER' || account.isListener) && initialBalanceType === 'earnings'
        ? 'earnings'
        : 'coins'
      setBalanceType(nextType)
      setOperation('add')
      setAmountInput('')
      setReason('')
      setFormError('')
      setShowConfirm(false)
      setSubmitting(false)
      setSubmitError('')
    }
  }, [visible, account, initialBalanceType])

  if (!visible || !account) return null

  const currentCoins = Math.max(0, Number(account.coins) || 0)
  const currentEarnings = Math.max(0, Number(account.totalEarnings ?? account.earnings) || 0)
  const currentBalance = balanceType === 'earnings' ? currentEarnings : currentCoins

  const round2 = (n) => Math.round(n * 100) / 100

  const handleBalanceTypeSwitch = (nextType) => {
    setBalanceType(nextType)
    setFormError('')
    if (operation === 'set') {
      const base = nextType === 'earnings' ? currentEarnings : currentCoins
      setAmountInput(String(base))
    } else {
      setAmountInput('')
    }
  }

  const handleOperationSwitch = (nextOp) => {
    setOperation(nextOp)
    setFormError('')
    if (nextOp === 'set') {
      setAmountInput(String(currentBalance))
    } else if (operation === 'set') {
      setAmountInput('')
    }
  }

  // Live preview calculation
  const rawTrimmed = amountInput.trim()
  const parsedAmount = rawTrimmed === '' ? NaN : Number(rawTrimmed)
  const isAmountNumeric = rawTrimmed !== '' && Number.isFinite(parsedAmount) && parsedAmount >= 0
  const isValidCoinInt = balanceType !== 'coins' || (isAmountNumeric && Number.isInteger(parsedAmount))

  let previewNewBalance = currentBalance
  let previewDelta = 0
  let validationMessage = ''

  if (rawTrimmed !== '') {
    if (!isAmountNumeric) {
      validationMessage = 'Enter a valid non-negative number'
    } else if (!isValidCoinInt) {
      validationMessage = 'Coins must be a whole number'
    } else if (operation !== 'set' && parsedAmount <= 0) {
      validationMessage = 'Adjustment amount must be greater than 0'
    } else {
      const cleanAmt = balanceType === 'coins' ? parsedAmount : round2(parsedAmount)
      if (operation === 'set') {
        previewNewBalance = cleanAmt
      } else if (operation === 'add') {
        previewNewBalance = balanceType === 'coins'
          ? currentBalance + cleanAmt
          : round2(currentBalance + cleanAmt)
      } else if (cleanAmt > currentBalance) {
        validationMessage = `Cannot deduct more than current balance (${formatAmount(balanceType, currentBalance)})`
      } else {
        previewNewBalance = balanceType === 'coins'
          ? currentBalance - cleanAmt
          : round2(currentBalance - cleanAmt)
      }
      previewDelta = balanceType === 'coins'
        ? previewNewBalance - currentBalance
        : round2(previewNewBalance - currentBalance)

      if (!validationMessage && previewDelta === 0) {
        validationMessage = 'New balance must differ from current balance'
      }
    }
  }

  const canProceedToConfirm = rawTrimmed !== '' && !validationMessage && previewDelta !== 0

  const handleOpenConfirmation = (e) => {
    e.preventDefault()
    if (!canProceedToConfirm) {
      setFormError(validationMessage || 'Please enter a valid balance amount')
      return
    }
    setFormError('')
    setSubmitError('')
    setShowConfirm(true)
  }

  const handleConfirmedSubmit = async () => {
    if (submitting) return
    const cleanAmt = balanceType === 'coins' ? parsedAmount : round2(parsedAmount)
    const targetId = account.id || account._id || account.userId

    setSubmitting(true)
    setSubmitError('')
    try {
      const res = await adminAPI.updateAccountBalance(targetId, {
        balanceType,
        operation,
        amount: cleanAmt,
        reason: reason.trim(),
        confirmed: true,
      })
      onSuccess?.(res?.data || {}, res?.message || 'Balance updated successfully')
      setShowConfirm(false)
      onClose?.()
    } catch (err) {
      setSubmitError(err?.message || 'Failed to update balance')
    } finally {
      setSubmitting(false)
    }
  }

  const quickPresets = balanceType === 'earnings' ? [100, 500, 1000, 3000] : [50, 100, 500, 1000]

  return (
    <>
      {/* Step 1: Balance Editor Modal */}
      <div
        className="modal-overlay"
        style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)',
          zIndex: 1150, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '20px', overflowY: 'auto',
        }}
        onClick={onClose}
      >
        <div
          className="modal-content"
          style={{
            width: '100%', maxWidth: 480,
            backgroundColor: 'var(--bg-secondary)', borderRadius: 18,
            padding: 'var(--card-padding, 22px)', border: '1px solid var(--border)',
            maxHeight: '90vh', overflowY: 'auto',
            boxShadow: '0 20px 60px rgba(0,0,0,0.65)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            gap: 12, paddingBottom: 14, borderBottom: '1px solid var(--border)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div style={{
                width: 38, height: 38, borderRadius: 11,
                background: 'var(--accent-gradient)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}>
                {balanceType === 'earnings'
                  ? <IoCashOutline size={18} color="#fff" />
                  : <IoWalletOutline size={18} color="#fff" />}
              </div>
              <div style={{ minWidth: 0 }}>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#fff' }}>
                  Edit {isListener ? 'Listener' : 'User'} Balance
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {account.name || 'Account'} {account.phone ? `• ${account.phone}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              style={{
                width: 32, height: 32, borderRadius: 10,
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

          <form onSubmit={handleOpenConfirmation} style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Balance Type Switcher for Listener */}
            {isListener && (
              <div>
                <span style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Select Balance to Edit
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {[
                    { key: 'earnings', label: 'Earnings (₹)', value: formatAmount('earnings', currentEarnings) },
                    { key: 'coins', label: 'Coins (🪙)', value: formatAmount('coins', currentCoins) },
                  ].map((item) => {
                    const active = balanceType === item.key
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleBalanceTypeSwitch(item.key)}
                        style={{
                          padding: '10px 12px', borderRadius: 12, textAlign: 'left',
                          border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                          backgroundColor: active ? 'rgba(139, 92, 246, 0.14)' : 'var(--bg-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 700, color: active ? '#C084FC' : 'var(--text-muted)' }}>
                          {item.label}
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: '#fff', marginTop: 2 }}>
                          {item.value}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Current Balance Banner (for Users, or highlighted active target) */}
            {!isListener && (
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '10px 14px', borderRadius: 12,
                backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)',
              }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
                  Current Coin Balance
                </span>
                <span style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>
                  {formatAmount('coins', currentBalance)}
                </span>
              </div>
            )}

            {/* Operation Mode */}
            <div>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Action
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {[
                  { key: 'add', label: 'Add (+)', color: '#34D399' },
                  { key: 'deduct', label: 'Deduct (-)', color: '#F87171' },
                  { key: 'set', label: 'Set Exact', color: '#A855F7' },
                ].map((op) => {
                  const active = operation === op.key
                  return (
                    <button
                      key={op.key}
                      type="button"
                      onClick={() => handleOperationSwitch(op.key)}
                      style={{
                        padding: '9px 8px', borderRadius: 10,
                        border: `1px solid ${active ? op.color : 'var(--border)'}`,
                        backgroundColor: active ? `${op.color}20` : 'var(--bg-primary)',
                        color: active ? op.color : '#9CA3AF',
                        fontSize: 12, fontWeight: 800, cursor: 'pointer',
                      }}
                    >
                      {op.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Amount Input */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                {operation === 'set'
                  ? `New ${balanceType === 'earnings' ? 'Earnings (₹)' : 'Coin Balance'}`
                  : operation === 'add'
                    ? `Amount to Add (${balanceType === 'earnings' ? '₹' : 'Coins'})`
                    : `Amount to Deduct (${balanceType === 'earnings' ? '₹' : 'Coins'})`}
              </label>
              <input
                type="number"
                min="0"
                step={balanceType === 'earnings' ? '0.01' : '1'}
                inputMode={balanceType === 'earnings' ? 'decimal' : 'numeric'}
                value={amountInput}
                onChange={(e) => { setFormError(''); setAmountInput(e.target.value) }}
                placeholder={balanceType === 'earnings' ? 'e.g. 500' : 'e.g. 250'}
                style={{
                  width: '100%', boxSizing: 'border-box',
                  backgroundColor: 'var(--bg-primary)',
                  border: `1px solid ${validationMessage || formError ? 'rgba(248, 113, 113, 0.7)' : 'var(--border)'}`,
                  borderRadius: 10, padding: '11px 12px',
                  fontSize: 16, fontWeight: 800, color: '#fff', outline: 'none',
                }}
              />

              {/* Quick preset pills */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {quickPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => { setFormError(''); setAmountInput(String(preset)) }}
                    style={{
                      padding: '4px 10px', borderRadius: 8,
                      backgroundColor: 'rgba(255,255,255,0.05)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-secondary)', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    {operation === 'set' ? '' : operation === 'add' ? '+' : '-'}{balanceType === 'earnings' ? `₹${preset}` : preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Preview */}
            {rawTrimmed !== '' && !validationMessage && (
              <div style={{
                padding: '10px 14px', borderRadius: 12,
                backgroundColor: previewDelta >= 0 ? 'rgba(52, 211, 153, 0.08)' : 'rgba(248, 113, 113, 0.08)',
                border: `1px solid ${previewDelta >= 0 ? 'rgba(52, 211, 153, 0.28)' : 'rgba(248, 113, 113, 0.28)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, fontWeight: 700 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{formatAmount(balanceType, currentBalance)}</span>
                  <IoArrowForward size={14} color="var(--text-muted)" />
                  <span style={{ color: '#fff', fontSize: 14, fontWeight: 800 }}>{formatAmount(balanceType, previewNewBalance)}</span>
                </div>
                <span style={{
                  fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 999,
                  backgroundColor: previewDelta >= 0 ? 'rgba(52, 211, 153, 0.16)' : 'rgba(248, 113, 113, 0.16)',
                  color: previewDelta >= 0 ? '#34D399' : '#F87171',
                }}>
                  {previewDelta >= 0 ? '+' : '-'}{balanceType === 'earnings'
                    ? `₹${Math.abs(previewDelta).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
                    : `${Math.abs(previewDelta).toLocaleString('en-IN')} Coins`}
                </span>
              </div>
            )}

            {(validationMessage || formError) && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '9px 12px', borderRadius: 10,
                backgroundColor: 'rgba(248, 113, 113, 0.12)',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                color: '#F87171', fontSize: 12, fontWeight: 600,
              }}>
                <IoAlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{validationMessage || formError}</span>
              </div>
            )}

            {/* Reason / Note */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Reason / Audit Note (Optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Manual top-up, refund correction..."
                style={{
                  width: '100%', boxSizing: 'border-box',
                  backgroundColor: 'var(--bg-primary)',
                  border: '1px solid var(--border)',
                  borderRadius: 10, padding: '10px 12px',
                  fontSize: 13, color: '#fff', outline: 'none',
                }}
              />
            </div>

            {/* Footer */}
            <div className="stack-mobile" style={{
              display: 'flex', justifyContent: 'flex-end', gap: 10,
              paddingTop: 10, borderTop: '1px solid var(--border)',
            }}>
              <button
                type="button"
                onClick={onClose}
                className="full-width-mobile"
                style={{
                  padding: '10px 16px', borderRadius: 12,
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  border: '1px solid var(--border)',
                  color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canProceedToConfirm}
                className="full-width-mobile"
                style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  padding: '10px 18px', borderRadius: 12, border: 'none',
                  background: 'var(--accent-gradient)',
                  color: '#fff', fontSize: 13, fontWeight: 800,
                  cursor: canProceedToConfirm ? 'pointer' : 'not-allowed',
                  opacity: canProceedToConfirm ? 1 : 0.45,
                }}
              >
                <IoCheckmarkCircle size={16} />
                Review &amp; Confirm
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Step 2: Separate Confirmation Dialog */}
      {showConfirm && (
        <div
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.88)', zIndex: 1300,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '20px',
          }}
          onClick={() => !submitting && setShowConfirm(false)}
        >
          <div
            className="confirm-dialog"
            style={{
              width: '100%', maxWidth: 420,
              backgroundColor: 'var(--bg-secondary)',
              borderRadius: 22, padding: 24,
              border: '1px solid rgba(139, 92, 246, 0.4)',
              boxShadow: '0 24px 64px rgba(0,0,0,0.75)',
              display: 'flex', flexDirection: 'column', alignItems: 'center',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{
              width: 54, height: 54, borderRadius: 27,
              backgroundColor: 'rgba(139, 92, 246, 0.16)',
              border: '1px solid rgba(139, 92, 246, 0.35)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              marginBottom: 12,
            }}>
              <IoShieldCheckmark size={26} color="#C084FC" />
            </div>

            <h3 style={{
              margin: '0 0 6px', fontSize: 18, fontWeight: 800,
              color: '#fff', fontFamily: 'var(--font-display)', textAlign: 'center',
            }}>
              Confirm Balance Change
            </h3>
            <p style={{
              margin: '0 0 16px', fontSize: 12.5, color: 'var(--text-secondary)',
              textAlign: 'center', lineHeight: 1.5,
            }}>
              You are about to update the <strong style={{ color: '#fff' }}>
                {balanceType === 'earnings' ? 'Listener Earnings' : 'Coin Wallet'}
              </strong> balance for <strong style={{ color: '#fff' }}>{account.name || 'this account'}</strong>.
            </p>

            {/* Summary Card */}
            <div style={{
              width: '100%', backgroundColor: 'var(--bg-tertiary)',
              borderRadius: 14, border: '1px solid var(--border)',
              padding: 14, marginBottom: 16,
              display: 'flex', flexDirection: 'column', gap: 8,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--text-muted)' }}>Previous Balance</span>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>{formatAmount(balanceType, currentBalance)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--text-muted)' }}>Adjustment</span>
                <span style={{
                  fontWeight: 800,
                  color: previewDelta >= 0 ? '#34D399' : '#F87171',
                }}>
                  {previewDelta >= 0 ? '+' : '-'}{balanceType === 'earnings'
                    ? `₹${Math.abs(previewDelta).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
                    : `${Math.abs(previewDelta).toLocaleString('en-IN')} Coins`}
                </span>
              </div>
              <div style={{ height: 1, backgroundColor: 'var(--border)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
                <span style={{ color: '#fff', fontWeight: 700 }}>New Balance</span>
                <span style={{ color: '#fff', fontWeight: 800, fontSize: 16 }}>{formatAmount(balanceType, previewNewBalance)}</span>
              </div>
              {reason.trim() && (
                <div style={{
                  marginTop: 4, paddingTop: 8, borderTop: '1px dashed var(--border)',
                  fontSize: 11.5, color: 'var(--text-secondary)',
                }}>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>Note: </span>
                  {reason.trim()}
                </div>
              )}
            </div>

            {submitError && (
              <div style={{
                width: '100%', boxSizing: 'border-box',
                marginBottom: 14, padding: '9px 12px', borderRadius: 10,
                backgroundColor: 'rgba(248, 113, 113, 0.12)',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                color: '#F87171', fontSize: 12, fontWeight: 600,
              }}>
                {submitError}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, width: '100%' }}>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirm(false)}
                style={{
                  flex: 1, height: 42, borderRadius: 12,
                  border: '1px solid var(--border)',
                  backgroundColor: 'rgba(255,255,255,0.05)',
                  color: '#D1D5DB', fontSize: 13, fontWeight: 700,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                }}
              >
                Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmedSubmit}
                style={{
                  flex: 1.3, height: 42, borderRadius: 12, border: 'none',
                  background: 'var(--accent-gradient)',
                  color: '#fff', fontSize: 13, fontWeight: 800,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  opacity: submitting ? 0.65 : 1,
                }}
              >
                {submitting ? 'Updating...' : 'Yes, Update Balance'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

