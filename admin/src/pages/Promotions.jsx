import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IoChevronBack, IoSparkles, IoGiftOutline, IoCall, IoVideocam,
  IoPeople, IoAdd, IoTrashOutline, IoCreateOutline, IoRefresh,
  IoClose, IoStar, IoShieldCheckmark, IoSaveOutline, IoAlertCircle,
} from 'react-icons/io5'
import { adminAPI } from '../utils/api'
import { sortByLatest } from '../utils/sortByLatest'
import ToastNotification from '../components/shared/ToastNotification'
import LimitedOfferEditor, { DEFAULT_LIMITED_OFFER } from '../components/admin/LimitedOfferEditor'
import EmptyWalletPopupEditor, { DEFAULT_EMPTY_WALLET_SIMULATION } from '../components/admin/EmptyWalletPopupEditor'

const DEFAULT_MARKETING = {
  enabled: true,
  showOnLogin: true,
  showAfterCall: true,
  callFrequency: 1,
  cooldownMinutes: 0,
}

const DEFAULT_SIMULATION = DEFAULT_EMPTY_WALLET_SIMULATION

const EMPTY_PROFILE_FORM = {
  name: '',
  category: 'Hindi',
  gender: 'Female',
  languages: 'Hindi, English',
  avatarIndex: 2,
  hookline: '',
  bio: '',
  expertiseTags: 'Friendly Chat, Life Advice',
  rating: 4.8,
  totalSessions: 45,
  audioEnabled: true,
  videoEnabled: true,
  chatEnabled: true,
  bestChoice: false,
  isVerified: true,
  isEnabled: true,
  ringDurationSeconds: 20,
}

const CATEGORY_COLORS = {
  Bengali: { bg: 'rgba(236, 72, 153, 0.14)', border: 'rgba(236, 72, 153, 0.35)', text: '#F472B6' },
  Hindi: { bg: 'rgba(139, 92, 246, 0.14)', border: 'rgba(139, 92, 246, 0.35)', text: '#C084FC' },
  Christian: { bg: 'rgba(6, 182, 212, 0.14)', border: 'rgba(6, 182, 212, 0.35)', text: '#22D3EE' },
  Other: { bg: 'rgba(148, 163, 184, 0.14)', border: 'rgba(148, 163, 184, 0.35)', text: '#CBD5E1' },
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

const getConfirmMeta = (confirmState) => {
  switch (confirmState?.type) {
    case 'reset':
      return {
        title: 'Restore Default Profiles?',
        message: 'This replaces all current sample profiles with the 6 default Bengali, Hindi, and Christian profiles.',
        confirmBg: '#8B5CF6',
      }
    case 'reset_marketing':
      return {
        title: 'Reset Marketing Settings?',
        message: 'Reset Coin Recharge & Post-Call Marketing Pop-up settings back to their defaults?',
        confirmBg: '#8B5CF6',
      }
    case 'reset_simulation':
      return {
        title: 'Reset Simulation Settings?',
        message: 'Reset Empty Wallet Incoming Call Simulation settings back to their defaults?',
        confirmBg: '#8B5CF6',
      }
    case 'reset_limited_offer':
      return {
        title: 'Reset Limited Time Offer?',
        message: 'Reset Limited Time Offer Pop-up title, icon, pricing source, and CTA back to defaults?',
        confirmBg: '#8B5CF6',
      }
    default:
      return {
        title: 'Delete Sample Profile?',
        message: `Remove "${confirmState?.profile?.name}" permanently from sample profiles?`,
        confirmBg: '#EF4444',
      }
  }
}

function ToggleSwitch({ checked, onChange, disabled, label, description }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      padding: '11px 14px',
      borderRadius: 14,
      backgroundColor: 'var(--bg-tertiary)',
      border: '1px solid var(--border)',
    }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{label}</div>
        {description && (
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{description}</div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        style={{
          position: 'relative',
          width: 44,
          height: 24,
          borderRadius: 999,
          border: 'none',
          backgroundColor: checked ? '#8B5CF6' : '#374151',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
          transition: 'background-color 0.2s',
          flexShrink: 0,
          padding: 0,
        }}
      >
        <span style={{
          position: 'absolute',
          top: 3,
          left: checked ? 23 : 3,
          width: 18,
          height: 18,
          borderRadius: '50%',
          backgroundColor: '#fff',
          transition: 'left 0.2s',
          boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
        }} />
      </button>
    </div>
  )
}

function SectionHeader({ icon: Icon, iconBg, iconBorder, iconColor, title, subtitle, right }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
      flexWrap: 'wrap',
      marginBottom: 16,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, flex: '1 1 240px', minWidth: 0 }}>
        <div style={{
          width: 38,
          height: 38,
          borderRadius: 11,
          backgroundColor: iconBg,
          border: `1px solid ${iconBorder}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
          <Icon size={20} color={iconColor} />
        </div>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: '#fff', margin: 0 }}>{title}</h3>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '2px 0 0', lineHeight: 1.4 }}>{subtitle}</p>
        </div>
      </div>
      {right}
    </div>
  )
}

export default function Promotions() {
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [marketing, setMarketing] = useState(DEFAULT_MARKETING)
  const [limitedOffer, setLimitedOffer] = useState(DEFAULT_LIMITED_OFFER)
  const [coinPackages, setCoinPackages] = useState([])
  const [simulation, setSimulation] = useState(DEFAULT_SIMULATION)
  const [sampleProfiles, setSampleProfiles] = useState([])
  const [sampleGlobalEnabled, setSampleGlobalEnabled] = useState(true)
  const [categoryFilter, setCategoryFilter] = useState('All')

  const [savingMarketing, setSavingMarketing] = useState(false)
  const [savingLimitedOffer, setSavingLimitedOffer] = useState(false)
  const [savingSimulation, setSavingSimulation] = useState(false)
  const [togglingGlobalSamples, setTogglingGlobalSamples] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [busyProfileId, setBusyProfileId] = useState(null)

  const [profileModalOpen, setProfileModalOpen] = useState(false)
  const [editingProfileId, setEditingProfileId] = useState(null)
  const [profileForm, setProfileForm] = useState(EMPTY_PROFILE_FORM)

  const [confirmState, setConfirmState] = useState(null)
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' })

  const showToast = useCallback((message, type = 'success') => {
    setToast({ visible: true, message, type })
  }, [])

  const dismissToast = useCallback(() => {
    setToast((t) => ({ ...t, visible: false }))
  }, [])

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true)
      const [settingsRes, samplesRes] = await Promise.all([
        adminAPI.getSettings(),
        adminAPI.getSampleListeners(),
      ])

      const sData = settingsRes?.data || {}
      if (sData.marketingPopup) {
        setMarketing({ ...DEFAULT_MARKETING, ...sData.marketingPopup })
      }
      if (sData.limitedOfferPopup) {
        setLimitedOffer({ ...DEFAULT_LIMITED_OFFER, ...sData.limitedOfferPopup })
      }
      if (Array.isArray(sData.coinPricing)) {
        const count = sData.activePackagesCount || sData.coinPricing.length
        setCoinPackages(
          sData.coinPricing
            .filter((p) => !p.isPopupOnly && String(p.id) !== '14' && p.googleProductId !== 'mingo_coins_75')
            .slice(0, count)
        )
      }
      if (sData.emptyWalletSimulation) {
        setSimulation({ ...DEFAULT_SIMULATION, ...sData.emptyWalletSimulation })
      }

      const sampleData = samplesRes?.data || {}
      setSampleProfiles(sortByLatest(Array.isArray(sampleData.profiles) ? sampleData.profiles : [], ['createdAt', 'updatedAt']))
      setSampleGlobalEnabled(
        sampleData.globalEnabled !== undefined
          ? Boolean(sampleData.globalEnabled)
          : sData.sampleListenersEnabled !== false
      )
    } catch (err) {
      showToast(err.message || 'Failed to load promotion settings', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  const handleSaveMarketing = async (e) => {
    e.preventDefault()
    const callFrequency = Number(marketing.callFrequency)
    const cooldownMinutes = Number(marketing.cooldownMinutes)
    if (isNaN(callFrequency) || callFrequency < 1) {
      showToast('Call frequency must be at least 1 call', 'error')
      return
    }
    if (isNaN(cooldownMinutes) || cooldownMinutes < 0) {
      showToast('Cooldown minutes must be 0 or higher', 'error')
      return
    }
    try {
      setSavingMarketing(true)
      const res = await adminAPI.updateSettings({
        marketingPopup: {
          enabled: Boolean(marketing.enabled),
          showOnLogin: Boolean(marketing.showOnLogin),
          showAfterCall: Boolean(marketing.showAfterCall),
          callFrequency,
          cooldownMinutes,
        },
      })
      if (res?.data?.marketingPopup) {
        setMarketing({ ...DEFAULT_MARKETING, ...res.data.marketingPopup })
      }
      showToast('Coin recharge & marketing pop-up settings saved')
    } catch (err) {
      showToast(err.message || 'Failed to save marketing settings', 'error')
    } finally {
      setSavingMarketing(false)
    }
  }

  const handleSaveSimulation = async (e) => {
    e.preventDefault()
    const delaySeconds = Number(simulation.delaySeconds)
    const cooldownMinutes = Number(simulation.cooldownMinutes)
    const offerCoins = Number(simulation.offerCoins ?? 75)
    const rechargeAmount = Number(simulation.rechargeAmount)
    const benefitAmount = Number(simulation.benefitAmount)

    if (isNaN(delaySeconds) || delaySeconds < 1 || delaySeconds > 60) {
      showToast('Delay must be between 1 and 60 seconds', 'error')
      return
    }
    if (isNaN(cooldownMinutes) || cooldownMinutes < 0) {
      showToast('Cooldown minutes must be 0 or higher', 'error')
      return
    }
    if (isNaN(offerCoins) || offerCoins < 1) {
      showToast('Offer coins must be at least 1', 'error')
      return
    }
    if (isNaN(rechargeAmount) || rechargeAmount < 1 || isNaN(benefitAmount) || benefitAmount < 1) {
      showToast('Recharge and benefit amounts must be at least 1', 'error')
      return
    }

    try {
      setSavingSimulation(true)
      const res = await adminAPI.updateSettings({
        emptyWalletSimulation: {
          enabled: Boolean(simulation.enabled),
          firstLoginOnly: Boolean(simulation.firstLoginOnly),
          delaySeconds,
          cooldownMinutes,
          callType: simulation.callType === 'video' ? 'video' : 'audio',
          callerName: String(simulation.callerName || '').trim(),
          callerAvatarIndex: Math.min(49, Math.max(0, Number(simulation.callerAvatarIndex) || 0)),
          popupTitle: String(simulation.popupTitle || 'Oops! Low Balance').trim(),
          popupMessage: String(simulation.popupMessage || "You don't have enough coins for this call. Recharge ₹49 and get benefits worth ₹59.").trim(),
          offerCoins: Math.round(offerCoins),
          rechargeAmount,
          benefitAmount,
          ctaText: String(simulation.ctaText || `Recharge ₹${rechargeAmount} Now`).trim(),
        },
      })
      if (res?.data?.emptyWalletSimulation) {
        setSimulation({ ...DEFAULT_SIMULATION, ...res.data.emptyWalletSimulation })
      }
      showToast('Empty wallet call simulation settings saved')
    } catch (err) {
      showToast(err.message || 'Failed to save simulation settings', 'error')
    } finally {
      setSavingSimulation(false)
    }
  }

  const handleSaveLimitedOffer = async (e) => {
    e.preventDefault()
    if (limitedOffer.iconType === 'custom_url' && !String(limitedOffer.customImageUrl || '').trim()) {
      showToast('Please upload an image or enter a custom image URL', 'error')
      return
    }
    const customCoins = Number(limitedOffer.customCoins) || 80
    const customOriginalPrice = Number(limitedOffer.customOriginalPrice) || 62
    const customNewPrice = Number(limitedOffer.customNewPrice) || 31
    if (limitedOffer.pricingMode === 'custom' && (customCoins < 1 || customOriginalPrice < 1 || customNewPrice < 1)) {
      showToast('Custom coins and prices must be at least 1', 'error')
      return
    }
    try {
      setSavingLimitedOffer(true)
      const res = await adminAPI.updateSettings({
        limitedOfferPopup: {
          subtitle: String(limitedOffer.subtitle || '').trim(),
          title: String(limitedOffer.title || '').trim(),
          iconType: limitedOffer.iconType || 'gift_image',
          customImageUrl: String(limitedOffer.customImageUrl || '').trim(),
          pricingMode: limitedOffer.pricingMode === 'custom' ? 'custom' : 'package',
          packageId: String(limitedOffer.packageId || '1'),
          customCoins,
          customOriginalPrice,
          customNewPrice,
          ctaText: String(limitedOffer.ctaText || '').trim(),
        },
      })
      if (res?.data?.limitedOfferPopup) {
        setLimitedOffer({ ...DEFAULT_LIMITED_OFFER, ...res.data.limitedOfferPopup })
      }
      showToast('Limited Time Offer pop-up settings saved')
    } catch (err) {
      showToast(err.message || 'Failed to save Limited Time Offer settings', 'error')
    } finally {
      setSavingLimitedOffer(false)
    }
  }

  const executeResetSection = async (sectionKey) => {
    const payload = sectionKey === 'marketing'
      ? { marketingPopup: DEFAULT_MARKETING }
      : sectionKey === 'limited_offer'
        ? { limitedOfferPopup: DEFAULT_LIMITED_OFFER }
        : { emptyWalletSimulation: DEFAULT_SIMULATION }

    try {
      if (sectionKey === 'marketing') setSavingMarketing(true)
      else if (sectionKey === 'limited_offer') setSavingLimitedOffer(true)
      else setSavingSimulation(true)

      const res = await adminAPI.updateSettings(payload)
      if (sectionKey === 'marketing') {
        setMarketing({ ...DEFAULT_MARKETING, ...(res?.data?.marketingPopup || {}) })
        showToast('Coin recharge & marketing pop-up settings reset to default')
      } else if (sectionKey === 'limited_offer') {
        setLimitedOffer({ ...DEFAULT_LIMITED_OFFER, ...(res?.data?.limitedOfferPopup || {}) })
        showToast('Limited Time Offer pop-up settings reset to default')
      } else {
        setSimulation({ ...DEFAULT_SIMULATION, ...(res?.data?.emptyWalletSimulation || {}) })
        showToast('Empty wallet simulation settings reset to default')
      }
    } catch (err) {
      showToast(err.message || 'Failed to reset settings to default', 'error')
    } finally {
      if (sectionKey === 'marketing') setSavingMarketing(false)
      else if (sectionKey === 'limited_offer') setSavingLimitedOffer(false)
      else setSavingSimulation(false)
      setConfirmState(null)
    }
  }

  const handleToggleGlobalSamples = async (nextVal) => {
    try {
      setTogglingGlobalSamples(true)
      setSampleGlobalEnabled(nextVal)
      await adminAPI.updateSettings({ sampleListenersEnabled: nextVal })
      showToast(nextVal ? 'Sample listener profiles enabled globally' : 'Sample listener profiles hidden globally')
    } catch (err) {
      setSampleGlobalEnabled(!nextVal)
      showToast(err.message || 'Failed to update sample visibility', 'error')
    } finally {
      setTogglingGlobalSamples(false)
    }
  }

  const handleToggleProfileEnabled = async (profile) => {
    try {
      setBusyProfileId(profile._id)
      const res = await adminAPI.updateSampleListener(profile._id, {
        isEnabled: !profile.isEnabled,
      })
      const updated = res?.data
      if (updated) {
        setSampleProfiles((prev) => prev.map((p) => (p._id === profile._id ? updated : p)))
      }
      showToast(`${profile.name} ${!profile.isEnabled ? 'enabled' : 'disabled'}`)
    } catch (err) {
      showToast(err.message || 'Failed to toggle sample listener', 'error')
    } finally {
      setBusyProfileId(null)
    }
  }

  const openCreateModal = () => {
    setEditingProfileId(null)
    setProfileForm(EMPTY_PROFILE_FORM)
    setProfileModalOpen(true)
  }

  const openEditModal = (profile) => {
    setEditingProfileId(profile._id)
    setProfileForm({
      name: profile.name || '',
      category: profile.category || 'Hindi',
      gender: profile.gender || 'Female',
      languages: Array.isArray(profile.languages) ? profile.languages.join(', ') : 'Hindi',
      avatarIndex: profile.avatarIndex ?? 0,
      hookline: profile.hookline || '',
      bio: profile.bio || '',
      expertiseTags: Array.isArray(profile.expertiseTags) ? profile.expertiseTags.join(', ') : '',
      rating: profile.rating ?? 4.8,
      totalSessions: profile.totalSessions ?? 45,
      audioEnabled: profile.audioEnabled !== false,
      videoEnabled: profile.videoEnabled !== false,
      chatEnabled: profile.chatEnabled !== false,
      bestChoice: Boolean(profile.bestChoice),
      isVerified: profile.isVerified !== false,
      isEnabled: profile.isEnabled !== false,
      ringDurationSeconds: profile.ringDurationSeconds ?? 20,
    })
    setProfileModalOpen(true)
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    if (!profileForm.name || profileForm.name.trim().length < 2) {
      showToast('Profile name must be at least 2 characters', 'error')
      return
    }
    const payload = {
      name: profileForm.name.trim(),
      category: profileForm.category,
      gender: profileForm.gender,
      languages: profileForm.languages,
      avatarIndex: Math.min(49, Math.max(0, Number(profileForm.avatarIndex) || 0)),
      hookline: profileForm.hookline.trim(),
      bio: profileForm.bio.trim(),
      expertiseTags: profileForm.expertiseTags,
      rating: Math.min(5, Math.max(0, Number(profileForm.rating) || 4.8)),
      totalSessions: Math.max(0, Number(profileForm.totalSessions) || 0),
      audioEnabled: Boolean(profileForm.audioEnabled),
      videoEnabled: Boolean(profileForm.videoEnabled),
      chatEnabled: Boolean(profileForm.chatEnabled),
      bestChoice: Boolean(profileForm.bestChoice),
      isVerified: Boolean(profileForm.isVerified),
      isEnabled: Boolean(profileForm.isEnabled),
      ringDurationSeconds: Math.min(45, Math.max(5, Number(profileForm.ringDurationSeconds) || 20)),
    }

    try {
      setSavingProfile(true)
      if (editingProfileId) {
        const res = await adminAPI.updateSampleListener(editingProfileId, payload)
        if (res?.data) {
          setSampleProfiles((prev) => sortByLatest(prev.map((p) => (p._id === editingProfileId ? res.data : p)), ['createdAt', 'updatedAt']))
        }
        showToast('Sample listener updated')
      } else {
        const res = await adminAPI.createSampleListener(payload)
        if (res?.data) {
          setSampleProfiles((prev) => sortByLatest([...prev, res.data], ['createdAt', 'updatedAt']))
        }
        showToast('Sample listener created')
      }
      setProfileModalOpen(false)
    } catch (err) {
      showToast(err.message || 'Failed to save sample listener', 'error')
    } finally {
      setSavingProfile(false)
    }
  }

  const executeDeleteProfile = async (profile) => {
    try {
      setBusyProfileId(profile._id)
      await adminAPI.deleteSampleListener(profile._id)
      setSampleProfiles((prev) => prev.filter((p) => p._id !== profile._id))
      showToast(`Deleted ${profile.name}`)
    } catch (err) {
      showToast(err.message || 'Failed to delete sample listener', 'error')
    } finally {
      setBusyProfileId(null)
      setConfirmState(null)
    }
  }

  const executeResetDefaults = async () => {
    try {
      setLoading(true)
      const res = await adminAPI.resetSampleListeners()
      const data = res?.data || {}
      setSampleProfiles(sortByLatest(Array.isArray(data.profiles) ? data.profiles : [], ['createdAt', 'updatedAt']))
      setSampleGlobalEnabled(true)
      showToast('Restored the 6 default Bengali, Hindi, and Christian sample profiles')
    } catch (err) {
      showToast(err.message || 'Failed to restore defaults', 'error')
    } finally {
      setLoading(false)
      setConfirmState(null)
    }
  }

  const filteredProfiles = categoryFilter === 'All'
    ? sampleProfiles
    : sampleProfiles.filter((p) => (p.category || 'Other') === categoryFilter)

  const categoryCounts = {
    All: sampleProfiles.length,
    Bengali: sampleProfiles.filter((p) => p.category === 'Bengali').length,
    Hindi: sampleProfiles.filter((p) => p.category === 'Hindi').length,
    Christian: sampleProfiles.filter((p) => p.category === 'Christian').length,
    Other: sampleProfiles.filter((p) => p.category === 'Other').length,
  }

  return (
    <div className="page-wrap" style={{ backgroundColor: 'var(--bg-primary)', minHeight: '100vh', padding: 'var(--page-padding)' }}>
      {/* Header */}
      <div className="page-hdr-row" style={{ display: 'flex', alignItems: 'center', marginBottom: 18, gap: 12, flexWrap: 'wrap' }}>
        <button
          className="back-btn"
          onClick={() => navigate(-1)}
          style={{
            background: 'var(--bg-tertiary)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            width: 40,
            height: 40,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <IoChevronBack size={20} color="#fff" />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
          <div className="icon-box" style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: 'var(--accent-gradient)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <IoSparkles size={18} color="#fff" />
          </div>
          <div style={{ minWidth: 0 }}>
            <h1 className="page-header-title" style={{
              color: 'var(--text-primary)',
              fontSize: 'var(--header-font-size)',
              fontWeight: 800,
              margin: 0,
              letterSpacing: '-0.3px',
            }}>
              Promotions &amp; Sample Profiles
            </h1>
          </div>
        </div>
      </div>

      {/* Section 1: Coin Recharge & Post-Call Marketing Pop-up */}
      <form
        onSubmit={handleSaveMarketing}
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border)',
          padding: 'var(--card-padding)',
          marginBottom: 'var(--section-gap)',
        }}
      >
        <SectionHeader
          icon={IoGiftOutline}
          iconBg="rgba(168, 85, 247, 0.14)"
          iconBorder="rgba(168, 85, 247, 0.32)"
          iconColor="#C084FC"
          title="Coin Recharge & Post-Call Marketing Pop-up"
          subtitle="Show coin purchase offer on login and re-trigger after users submit a call review and return to the dashboard."
        />

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
          gap: 12,
          marginBottom: 14,
        }}>
          <ToggleSwitch
            label="Master Pop-up Enabled"
            description="Globally enable coin marketing pop-ups"
            checked={marketing.enabled}
            onChange={(val) => setMarketing((m) => ({ ...m, enabled: val }))}
            disabled={loading || savingMarketing}
          />
          <ToggleSwitch
            label="Show Offer on Login"
            description="Display starter/discount offer when opening home"
            checked={marketing.showOnLogin}
            onChange={(val) => setMarketing((m) => ({ ...m, showOnLogin: val }))}
            disabled={loading || savingMarketing || !marketing.enabled}
          />
          <ToggleSwitch
            label="Show After Call Review"
            description="Trigger offer on dashboard right after call rating"
            checked={marketing.showAfterCall}
            onChange={(val) => setMarketing((m) => ({ ...m, showAfterCall: val }))}
            disabled={loading || savingMarketing || !marketing.enabled}
          />
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
          gap: 14,
          marginBottom: 16,
        }}>
          <div>
            <label style={labelStyle}>Show Every N Calls (Post-Call Frequency)</label>
            <input
              type="number"
              min={1}
              value={marketing.callFrequency}
              onChange={(e) => setMarketing((m) => ({ ...m, callFrequency: e.target.value }))}
              disabled={loading || savingMarketing}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Post-Call Cooldown (Minutes, 0 = Every Trigger)</label>
            <input
              type="number"
              min={0}
              value={marketing.cooldownMinutes}
              onChange={(e) => setMarketing((m) => ({ ...m, cooldownMinutes: e.target.value }))}
              disabled={loading || savingMarketing}
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={loading || savingMarketing}
            onClick={() => setConfirmState({ type: 'reset_marketing' })}
            style={{
              ...secondaryResetBtnStyle,
              cursor: loading || savingMarketing ? 'not-allowed' : 'pointer',
              opacity: loading || savingMarketing ? 0.6 : 1,
            }}
          >
            <IoRefresh size={16} />
            <span>Reset to Default</span>
          </button>

          <button
            type="submit"
            disabled={loading || savingMarketing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 20px',
              borderRadius: 12,
              border: 'none',
              background: 'var(--accent-gradient)',
              color: '#fff',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: loading || savingMarketing ? 'not-allowed' : 'pointer',
              opacity: loading || savingMarketing ? 0.65 : 1,
            }}
          >
            <IoSaveOutline size={17} />
            <span>{savingMarketing ? 'Saving...' : 'Save Marketing Settings'}</span>
          </button>
        </div>
      </form>

      {/* Section 1B: Limited Time Offer Pop-up Editor */}
      <LimitedOfferEditor
        value={limitedOffer}
        onChange={setLimitedOffer}
        coinPackages={coinPackages}
        loading={loading}
        saving={savingLimitedOffer}
        onSave={handleSaveLimitedOffer}
        onResetClick={() => setConfirmState({ type: 'reset_limited_offer' })}
        onToast={showToast}
      />

      {/* Section 2: Empty Wallet Incoming Call & Low Balance Pop-up Editor */}
      <EmptyWalletPopupEditor
        value={simulation}
        onChange={setSimulation}
        loading={loading}
        saving={savingSimulation}
        onSave={handleSaveSimulation}
        onResetClick={() => setConfirmState({ type: 'reset_simulation' })}
      />

      {/* Section 3: Sample / Fake Listener Profiles */}
      <div style={{
        backgroundColor: 'var(--bg-secondary)',
        borderRadius: 'var(--radius-xl)',
        border: '1px solid var(--border)',
        padding: 'var(--card-padding)',
        marginBottom: 40,
      }}>
        <SectionHeader
          icon={IoPeople}
          iconBg="rgba(96, 165, 250, 0.14)"
          iconBorder="rgba(96, 165, 250, 0.32)"
          iconColor="#60A5FA"
          title="Sample / Fake Listener Profiles"
          subtitle="Always shown online. Calls check user balance normally, ring without answering, and exit to Missed Call with 0 coin deduction."
          right={
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={openCreateModal}
                disabled={loading}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 15px',
                  borderRadius: 11,
                  border: 'none',
                  background: 'var(--accent-gradient)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <IoAdd size={17} />
                <span>Add Sample</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmState({ type: 'reset' })}
                disabled={loading}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 14px',
                  borderRadius: 11,
                  border: '1px solid var(--border)',
                  backgroundColor: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <IoRefresh size={15} />
                <span>Restore Defaults</span>
              </button>
            </div>
          }
        />

        <div style={{ marginBottom: 14 }}>
          <ToggleSwitch
            label="Show Sample Profiles Online Globally"
            description="When disabled, all sample profiles are hidden from user discovery lists and calling endpoints"
            checked={sampleGlobalEnabled}
            onChange={handleToggleGlobalSamples}
            disabled={loading || togglingGlobalSamples}
          />
        </div>

        {/* Category Filter Tabs */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          {['All', 'Bengali', 'Hindi', 'Christian', 'Other'].map((cat) => {
            const active = categoryFilter === cat
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 13px',
                  borderRadius: 999,
                  border: `1px solid ${active ? '#8B5CF6' : 'var(--border)'}`,
                  backgroundColor: active ? 'rgba(139, 92, 246, 0.2)' : 'var(--bg-tertiary)',
                  color: active ? '#E9D5FF' : 'var(--text-secondary)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <span>{cat}</span>
                <span style={{
                  padding: '1px 7px',
                  borderRadius: 999,
                  backgroundColor: active ? 'rgba(139, 92, 246, 0.35)' : 'rgba(255,255,255,0.06)',
                  fontSize: 11,
                }}>
                  {categoryCounts[cat] ?? 0}
                </span>
              </button>
            )
          })}
        </div>

        {/* Profile Grid */}
        {loading ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
            Loading sample listener profiles...
          </div>
        ) : filteredProfiles.length === 0 ? (
          <div style={{
            padding: 28,
            textAlign: 'center',
            borderRadius: 16,
            border: '1px dashed var(--border)',
            color: 'var(--text-muted)',
            fontSize: 13.5,
          }}>
            No sample profiles in this category. Click &quot;Add Sample&quot; or &quot;Restore Defaults&quot;.
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 275px), 1fr))',
            gap: 14,
          }}>
            {filteredProfiles.map((p) => {
              const catStyle = CATEGORY_COLORS[p.category] || CATEGORY_COLORS.Other
              const isBusy = busyProfileId === p._id
              return (
                <div
                  key={p._id}
                  style={{
                    backgroundColor: 'var(--bg-tertiary)',
                    borderRadius: 16,
                    border: `1px solid ${p.isEnabled ? 'var(--border)' : 'rgba(248, 113, 113, 0.25)'}`,
                    padding: 16,
                    opacity: p.isEnabled && sampleGlobalEnabled ? 1 : 0.65,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  {/* Top Row */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 15, fontWeight: 800, color: '#fff' }}>{p.name}</span>
                        {p.isVerified && <IoShieldCheckmark size={14} color="#34D399" title="Verified badge" />}
                        {p.bestChoice && <IoStar size={14} color="#FBBF24" title="Best Choice" />}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 9px',
                          borderRadius: 999,
                          backgroundColor: catStyle.bg,
                          border: `1px solid ${catStyle.border}`,
                          color: catStyle.text,
                        }}>
                          {p.category || 'Other'}
                        </span>
                        <span style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: p.isEnabled ? '#34D399' : '#F87171',
                        }}>
                          ● {p.isEnabled ? 'Always Online' : 'Disabled'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleProfileEnabled(p)}
                      title={p.isEnabled ? 'Disable profile' : 'Enable profile'}
                      style={{
                        position: 'relative',
                        width: 40,
                        height: 22,
                        borderRadius: 999,
                        border: 'none',
                        backgroundColor: p.isEnabled ? '#34D399' : '#374151',
                        cursor: isBusy ? 'wait' : 'pointer',
                        flexShrink: 0,
                        padding: 0,
                      }}
                    >
                      <span style={{
                        position: 'absolute',
                        top: 3,
                        left: p.isEnabled ? 21 : 3,
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        backgroundColor: '#fff',
                        transition: 'left 0.2s',
                      }} />
                    </button>
                  </div>

                  {/* Hookline */}
                  {p.hookline && (
                    <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                      {p.hookline}
                    </p>
                  )}

                  {/* Meta Pills */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
                    <span style={{ padding: '3px 8px', borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.04)' }}>
                      {(p.languages || []).join(', ') || 'Hindi'}
                    </span>
                    <span style={{ padding: '3px 8px', borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.04)' }}>
                      ★ {Number(p.rating || 4.8).toFixed(1)} · {p.totalSessions || 0} calls
                    </span>
                    <span style={{ padding: '3px 8px', borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.04)' }}>
                      {p.ringDurationSeconds || 20}s ring
                    </span>
                    <span style={{ padding: '3px 8px', borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.04)', color: '#C084FC' }}>
                      {[p.audioEnabled !== false && 'Audio', p.videoEnabled !== false && 'Video', p.chatEnabled !== false && 'Chat'].filter(Boolean).join(' · ') || 'No channels'}
                    </span>
                  </div>

                  {/* Actions */}
                  <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      disabled={isBusy}
                      style={{
                        flex: 1,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '8px 12px',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        backgroundColor: 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <IoCreateOutline size={15} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmState({ type: 'delete', profile: p })}
                      disabled={isBusy}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '8px 12px',
                        borderRadius: 10,
                        border: '1px solid rgba(248, 113, 113, 0.3)',
                        backgroundColor: 'rgba(248, 113, 113, 0.1)',
                        color: '#FCA5A5',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <IoTrashOutline size={15} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Sample Profile Modal */}
      {profileModalOpen && (
        <div
          className="modal-overlay"
          onClick={() => !savingProfile && setProfileModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 1000,
          }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 560,
              maxHeight: '88vh',
              overflowY: 'auto',
              backgroundColor: 'var(--bg-secondary)',
              borderRadius: 'var(--radius-xl)',
              border: '1px solid var(--border)',
              padding: 22,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#fff' }}>
                {editingProfileId ? 'Edit Sample Profile' : 'Add Sample Profile'}
              </h2>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                style={{
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  width: 34,
                  height: 34,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#fff',
                }}
              >
                <IoClose size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Full Name *</label>
                  <input
                    type="text"
                    required
                    value={profileForm.name}
                    onChange={(e) => setProfileForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Riya Sen"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Category</label>
                  <select
                    value={profileForm.category}
                    onChange={(e) => setProfileForm((f) => ({ ...f, category: e.target.value }))}
                    style={inputStyle}
                  >
                    <option value="Bengali">Bengali</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Christian">Christian</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Gender</label>
                  <select
                    value={profileForm.gender}
                    onChange={(e) => setProfileForm((f) => ({ ...f, gender: e.target.value }))}
                    style={inputStyle}
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Languages (comma-separated)</label>
                  <input
                    type="text"
                    value={profileForm.languages}
                    onChange={(e) => setProfileForm((f) => ({ ...f, languages: e.target.value }))}
                    placeholder="Bengali, Hindi"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Avatar Index (0–49)</label>
                  <input
                    type="number"
                    min={0}
                    max={49}
                    value={profileForm.avatarIndex}
                    onChange={(e) => setProfileForm((f) => ({ ...f, avatarIndex: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Ring Duration Before Missed Call (5–45s)</label>
                  <input
                    type="number"
                    min={5}
                    max={45}
                    value={profileForm.ringDurationSeconds}
                    onChange={(e) => setProfileForm((f) => ({ ...f, ringDurationSeconds: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Rating (0–5)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={5}
                    value={profileForm.rating}
                    onChange={(e) => setProfileForm((f) => ({ ...f, rating: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Display Session Count</label>
                  <input
                    type="number"
                    min={0}
                    value={profileForm.totalSessions}
                    onChange={(e) => setProfileForm((f) => ({ ...f, totalSessions: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label style={labelStyle}>Hookline</label>
                <input
                  type="text"
                  value={profileForm.hookline}
                  onChange={(e) => setProfileForm((f) => ({ ...f, hookline: e.target.value }))}
                  placeholder="Short tagline shown on cards"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Expertise Tags (comma-separated)</label>
                <input
                  type="text"
                  value={profileForm.expertiseTags}
                  onChange={(e) => setProfileForm((f) => ({ ...f, expertiseTags: e.target.value }))}
                  placeholder="Friendly Chat, Music, Life Advice"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Bio</label>
                <textarea
                  rows={3}
                  value={profileForm.bio}
                  onChange={(e) => setProfileForm((f) => ({ ...f, bio: e.target.value }))}
                  placeholder="Brief bio displayed on the public profile"
                  style={{ ...inputStyle, resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: 10 }}>
                {[
                  ['isEnabled', 'Profile Enabled'],
                  ['audioEnabled', 'Audio Calls'],
                  ['videoEnabled', 'Video Calls'],
                  ['chatEnabled', 'Chat Enabled'],
                  ['bestChoice', 'Best Choice'],
                  ['isVerified', 'Verified Badge'],
                ].map(([key, lbl]) => (
                  <label
                    key={key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '9px 12px',
                      borderRadius: 10,
                      backgroundColor: 'var(--bg-tertiary)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(profileForm[key])}
                      onChange={(e) => setProfileForm((f) => ({ ...f, [key]: e.target.checked }))}
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  disabled={savingProfile}
                  style={{
                    padding: '10px 16px',
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--bg-tertiary)',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  style={{
                    padding: '10px 20px',
                    borderRadius: 12,
                    border: 'none',
                    background: 'var(--accent-gradient)',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: savingProfile ? 'wait' : 'pointer',
                  }}
                >
                  {savingProfile ? 'Saving...' : editingProfileId ? 'Save Changes' : 'Create Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmState && (() => {
        const meta = getConfirmMeta(confirmState)
        return (
          <div
            className="modal-overlay"
            onClick={() => setConfirmState(null)}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(0,0,0,0.72)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
              zIndex: 1100,
            }}
          >
            <div
              className="confirm-dialog"
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 380,
                backgroundColor: 'var(--bg-secondary)',
                borderRadius: 'var(--radius-xl)',
                border: '1px solid var(--border)',
                padding: 24,
                textAlign: 'center',
              }}
            >
              <div style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                margin: '0 auto 14px',
                backgroundColor: 'rgba(248, 113, 113, 0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <IoAlertCircle size={24} color="#F87171" />
              </div>
              <h2 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: '#fff' }}>
                {meta.title}
              </h2>
              <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {meta.message}
              </p>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setConfirmState(null)}
                  style={{
                    flex: 1,
                    padding: '10px 14px',
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--bg-tertiary)',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirmState.type === 'reset') executeResetDefaults()
                    else if (confirmState.type === 'reset_marketing') executeResetSection('marketing')
                    else if (confirmState.type === 'reset_limited_offer') executeResetSection('limited_offer')
                    else if (confirmState.type === 'reset_simulation') executeResetSection('simulation')
                    else executeDeleteProfile(confirmState.profile)
                  }}
                  style={{
                    flex: 1,
                    padding: '10px 14px',
                    borderRadius: 12,
                    border: 'none',
                    backgroundColor: meta.confirmBg,
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      <ToastNotification
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onDismiss={dismissToast}
      />
    </div>
  )
}
