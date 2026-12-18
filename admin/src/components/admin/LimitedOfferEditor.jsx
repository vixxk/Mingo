import { useRef, useState } from 'react'
import {
  IoGift, IoFlash, IoPricetag, IoSparkles, IoRibbon, IoTrophy,
  IoImageOutline, IoCloudUploadOutline, IoRefresh, IoSaveOutline, IoClose,
} from 'react-icons/io5'
import { adminAPI } from '../../utils/api'
import limitedOfferArt from '../../assets/limited_offer_art.png'

export const DEFAULT_LIMITED_OFFER = {
  subtitle: 'Limited Time Offer',
  title: '',
  iconType: 'gift_image',
  customImageUrl: '',
  pricingMode: 'package',
  packageId: '1',
  customCoins: 80,
  customOriginalPrice: 62,
  customNewPrice: 31,
  ctaText: '',
}

const ICON_PRESETS = [
  { key: 'gift_image', label: 'Offer Art', isArt: true },
  { key: 'gift', label: 'Gift Box', icon: IoGift, color: '#34D399' },
  { key: 'flash', label: 'Flash Deal', icon: IoFlash, color: '#FBBF24' },
  { key: 'pricetag', label: 'Offer Tag', icon: IoPricetag, color: '#4ADE80' },
  { key: 'sparkles', label: 'Sparkles', icon: IoSparkles, color: '#A7F3D0' },
  { key: 'ribbon', label: 'VIP Badge', icon: IoRibbon, color: '#F472B6' },
  { key: 'trophy', label: 'Reward', icon: IoTrophy, color: '#F59E0B' },
  { key: 'custom_url', label: 'Custom Image', icon: IoImageOutline, color: '#60A5FA' },
]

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

export default function LimitedOfferEditor({
  value,
  onChange,
  coinPackages = [],
  loading = false,
  saving = false,
  onSave,
  onResetClick,
  onToast,
}) {
  const offer = { ...DEFAULT_LIMITED_OFFER, ...(value || {}) }
  const [uploadingImage, setUploadingImage] = useState(false)
  const fileInputRef = useRef(null)

  const packagesList = (Array.isArray(coinPackages) ? coinPackages : []).filter(
    (p) => !p.isPopupOnly && String(p.id || p._id) !== '14' && p.googleProductId !== 'mingo_coins_75'
  )
  const selectedPkg =
    packagesList.find((p) => String(p.id || p._id) === String(offer.packageId)) ||
    packagesList.find((p) => Number(p.coins) === 80) ||
    packagesList[0] ||
    { id: '1', offerGoogleProductId: 'mingo_coins_80_offer', coins: 80, originalPrice: 62, price: 62, discount: 0, tag: 'Starter Offer' }

  const isStarterOfferPkg =
    String(selectedPkg.id) === '1' ||
    selectedPkg.offerGoogleProductId === 'mingo_coins_80_offer' ||
    String(selectedPkg.tag || '').toLowerCase() === 'starter offer'

  const previewCoins = offer.pricingMode === 'custom'
    ? (Number(offer.customCoins) || 80)
    : (Number(selectedPkg.coins) || 80)

  const previewOrigPrice = offer.pricingMode === 'custom'
    ? (Number(offer.customOriginalPrice) || 62)
    : (Number(selectedPkg.originalPrice ?? selectedPkg.price) || 62)

  const previewNewPrice = offer.pricingMode === 'custom'
    ? (Number(offer.customNewPrice) || 31)
    : (isStarterOfferPkg && (Number(selectedPkg.price) || 0) >= previewOrigPrice
        ? Math.round(previewOrigPrice * 0.5)
        : (Number(selectedPkg.price) || 62))

  const previewTitle = offer.title?.trim()
    ? offer.title.trim()
    : (Number(selectedPkg.discount) > 0
      ? `${selectedPkg.discount}% Off`
      : (selectedPkg.tag || 'Starter Offer'))

  const previewSubtitle = offer.subtitle?.trim() || 'Limited Time Offer'

  const previewCta = offer.ctaText?.trim()
    ? offer.ctaText.trim().replace(/\{coins\}/gi, String(previewCoins))
    : `Add ${previewCoins} Coins`

  const handleUploadImage = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onToast?.('Please select a valid PNG, JPG, or WEBP image', 'error')
      return
    }
    try {
      setUploadingImage(true)
      const urlRes = await adminAPI.getOfferIconUploadUrl({
        fileName: file.name,
        fileType: file.type,
      })
      const { uploadUrl, fileUrl } = urlRes?.data || {}
      if (!uploadUrl || !fileUrl) throw new Error('Failed to obtain upload URL')

      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      })
      if (!putRes.ok) throw new Error(`Upload failed (${putRes.status})`)

      onChange({
        ...offer,
        iconType: 'custom_url',
        customImageUrl: fileUrl,
      })
      onToast?.('Offer image uploaded successfully')
    } catch (err) {
      onToast?.(err?.message || 'Failed to upload offer image', 'error')
    } finally {
      setUploadingImage(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const renderPreviewVisual = () => {
    if (offer.iconType === 'custom_url' && offer.customImageUrl?.trim()) {
      return (
        <img
          src={offer.customImageUrl.trim()}
          alt="Offer visual"
          style={{ width: 108, height: 108, objectFit: 'contain', borderRadius: 16 }}
        />
      )
    }
    if (offer.iconType === 'gift_image' || (offer.iconType === 'custom_url' && !offer.customImageUrl?.trim())) {
      return (
        <img
          src={limitedOfferArt}
          alt="Limited Time Offer"
          style={{ width: 118, height: 118, objectFit: 'contain' }}
        />
      )
    }
    const preset = ICON_PRESETS.find((p) => p.key === offer.iconType) || ICON_PRESETS[1]
    const IconComp = preset.icon || IoGift
    return (
      <div style={{
        width: 96,
        height: 96,
        borderRadius: 48,
        background: 'radial-gradient(circle, rgba(34,197,94,0.32) 0%, rgba(20,83,45,0.45) 70%, rgba(5,46,22,0.15) 100%)',
        border: '1.5px solid rgba(52, 211, 153, 0.5)',
        boxShadow: '0 0 28px rgba(34, 197, 94, 0.25)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <IconComp size={44} color={preset.color || '#34D399'} />
      </div>
    )
  }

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
            backgroundColor: 'rgba(34, 197, 94, 0.14)',
            border: '1px solid rgba(34, 197, 94, 0.32)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <IoPricetag size={19} color="#4ADE80" />
          </div>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: '#fff', margin: 0 }}>
              Limited Time Offer Pop-up
            </h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '2px 0 0', lineHeight: 1.4 }}>
              Customize headline, icon/illustration, featured coin deal, and CTA shown on the Limited Time Offer pop-up.
            </p>
          </div>
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
        gap: 18,
        alignItems: 'start',
      }}>
        {/* Left: Form Inputs */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
            gap: 12,
          }}>
            <div>
              <label style={labelStyle}>Pop-up Eyebrow / Subtitle</label>
              <input
                type="text"
                maxLength={60}
                value={offer.subtitle}
                onChange={(e) => onChange({ ...offer, subtitle: e.target.value })}
                placeholder="Limited Time Offer"
                disabled={loading || saving}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Headline Title (Blank = Auto from Package)</label>
              <input
                type="text"
                maxLength={80}
                value={offer.title}
                onChange={(e) => onChange({ ...offer, title: e.target.value })}
                placeholder="e.g. Starter Offer or Flash 50% Off"
                disabled={loading || saving}
                style={inputStyle}
              />
            </div>
          </div>

          {/* Icon / Image Picker */}
          <div>
            <label style={labelStyle}>Offer Visual / Icon (Replaces Coin Icon)</label>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))',
              gap: 8,
            }}>
              {ICON_PRESETS.map((item) => {
                const active = offer.iconType === item.key
                const IconComp = item.icon
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={loading || saving}
                    onClick={() => onChange({ ...offer, iconType: item.key })}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      padding: '10px 6px',
                      borderRadius: 12,
                      border: `1px solid ${active ? '#22C55E' : 'var(--border)'}`,
                      backgroundColor: active ? 'rgba(34, 197, 94, 0.14)' : 'var(--bg-tertiary)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {item.isArt ? (
                      <img src={limitedOfferArt} alt="" style={{ width: 24, height: 24, objectFit: 'contain', borderRadius: 4 }} />
                    ) : (
                      <IconComp size={20} color={active ? '#4ADE80' : item.color} />
                    )}
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                      {item.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Custom Image Upload / URL when selected */}
          {offer.iconType === 'custom_url' && (
            <div style={{
              padding: 12,
              borderRadius: 12,
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}>Custom Offer Image (URL or Upload)</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  type="url"
                  value={offer.customImageUrl}
                  onChange={(e) => onChange({ ...offer, customImageUrl: e.target.value })}
                  placeholder="https://... image URL"
                  disabled={loading || saving || uploadingImage}
                  style={{ ...inputStyle, flex: '1 1 180px', backgroundColor: 'var(--bg-primary)' }}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadImage}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading || saving || uploadingImage}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '10px 14px',
                    borderRadius: 12,
                    border: '1px solid rgba(96, 165, 250, 0.35)',
                    backgroundColor: 'rgba(96, 165, 250, 0.14)',
                    color: '#93C5FD',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: uploadingImage ? 'wait' : 'pointer',
                  }}
                >
                  <IoCloudUploadOutline size={16} />
                  <span>{uploadingImage ? 'Uploading...' : 'Upload Image'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Offer Source: Linked Package vs Custom Values */}
          <div>
            <label style={labelStyle}>Coins &amp; Pricing Source</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
              {[
                { key: 'package', label: 'Linked Coin Package' },
                { key: 'custom', label: 'Custom Display Deal' },
              ].map((mode) => {
                const active = offer.pricingMode === mode.key
                return (
                  <button
                    key={mode.key}
                    type="button"
                    disabled={loading || saving}
                    onClick={() => onChange({ ...offer, pricingMode: mode.key })}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      border: `1px solid ${active ? '#8B5CF6' : 'var(--border)'}`,
                      backgroundColor: active ? 'rgba(139, 92, 246, 0.18)' : 'var(--bg-tertiary)',
                      color: active ? '#E9D5FF' : 'var(--text-secondary)',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {mode.label}
                  </button>
                )
              })}
            </div>

            {offer.pricingMode === 'package' ? (
              <div>
                <select
                  value={offer.packageId || '1'}
                  onChange={(e) => onChange({ ...offer, packageId: e.target.value })}
                  disabled={loading || saving}
                  style={inputStyle}
                >
                  {packagesList.map((pkg) => {
                    const pid = String(pkg.id || pkg._id)
                    const isStarterOpt = pid === '1' || pkg.offerGoogleProductId === 'mingo_coins_80_offer'
                    const origP = Number(pkg.originalPrice ?? pkg.price) || 0
                    const effPrice =
                      isStarterOpt && (Number(pkg.price) || 0) >= origP
                        ? Math.round(origP * 0.5)
                        : Number(pkg.price)
                    return (
                      <option key={pid} value={pid}>
                        {pkg.coins} Coins — ₹{effPrice}{effPrice < origP ? ` (₹${origP} cut)` : ''} {pkg.tag ? `(${pkg.tag})` : ''}
                      </option>
                    )
                  })}
                  {packagesList.length === 0 && (
                    <option value="1">80 Coins — ₹31 (₹62 cut) (Starter Offer)</option>
                  )}
                </select>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5 }}>
                  Eligible first-time users automatically receive the active starter discount on the selected package.
                  {(selectedPkg.offerGoogleProductId || selectedPkg.googleProductId) && (
                    <span style={{ display: 'block', marginTop: 3, color: '#34D399', fontFamily: 'monospace', fontSize: 11 }}>
                      Play Store Checkout SKU: {selectedPkg.offerGoogleProductId || selectedPkg.googleProductId}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                gap: 10,
              }}>
                <div>
                  <label style={labelStyle}>Coins Shown</label>
                  <input
                    type="number"
                    min={1}
                    value={offer.customCoins}
                    onChange={(e) => onChange({ ...offer, customCoins: e.target.value })}
                    disabled={loading || saving}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Original Price (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={offer.customOriginalPrice}
                    onChange={(e) => onChange({ ...offer, customOriginalPrice: e.target.value })}
                    disabled={loading || saving}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Offer Price (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={offer.customNewPrice}
                    onChange={(e) => onChange({ ...offer, customNewPrice: e.target.value })}
                    disabled={loading || saving}
                    style={inputStyle}
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label style={labelStyle}>CTA Button Text (Blank = Add {'{coins}'} Coins)</label>
            <input
              type="text"
              maxLength={60}
              value={offer.ctaText}
              onChange={(e) => onChange({ ...offer, ctaText: e.target.value })}
              placeholder={`Add ${previewCoins} Coins (supports {coins} placeholder)`}
              disabled={loading || saving}
              style={inputStyle}
            />
          </div>
        </div>

        {/* Right: Authentic Mobile Pop-up Preview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={labelStyle}>Live Mobile Pop-up Preview</span>
          <div style={{
            position: 'relative',
            borderRadius: 24,
            padding: '26px 20px 24px',
            background: 'linear-gradient(180deg, #000000 0%, #052E16 55%, #14532D 100%)',
            border: '1px solid rgba(34, 197, 94, 0.5)',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            overflow: 'hidden',
          }}>
            <div style={{
              position: 'absolute',
              top: 14,
              right: 14,
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: '#22C55E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
            }}>
              <IoClose size={16} />
            </div>

            <div style={{ fontSize: 13, fontWeight: 500, color: '#fff', marginTop: 4 }}>
              {previewSubtitle}
            </div>
            <div style={{
              fontSize: 26,
              fontWeight: 900,
              color: '#fff',
              marginTop: 4,
              marginBottom: 14,
              letterSpacing: 0.4,
            }}>
              {previewTitle}
            </div>

            <div style={{
              height: 122,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
            }}>
              {renderPreviewVisual()}
            </div>

            <div style={{ fontSize: 22, fontWeight: 800, color: '#fff', marginBottom: 6 }}>
              {previewCoins} coins
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 18 }}>
              <span style={{ fontSize: 13, color: '#9CA3AF' }}>@</span>
              {previewOrigPrice !== previewNewPrice && (
                <span style={{ fontSize: 14, color: '#9CA3AF', textDecoration: 'line-through', textDecorationThickness: '1.5px' }}>
                  ₹{previewOrigPrice}
                </span>
              )}
              <span style={{ fontSize: 18, fontWeight: 700, color: '#fff' }}>
                ₹{previewNewPrice}
              </span>
            </div>

            <div style={{
              width: '100%',
              padding: '12px 16px',
              borderRadius: 30,
              background: 'linear-gradient(90deg, #22C55E 0%, #16A34A 100%)',
              color: '#fff',
              fontSize: 14.5,
              fontWeight: 700,
              boxShadow: '0 4px 16px rgba(34, 197, 94, 0.45)',
            }}>
              {previewCta}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Reset + Save Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 18 }}>
        <button
          type="button"
          disabled={loading || saving}
          onClick={onResetClick}
          style={{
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
            cursor: loading || saving ? 'not-allowed' : 'pointer',
            opacity: loading || saving ? 0.6 : 1,
          }}
        >
          <IoRefresh size={16} />
          <span>Reset to Default</span>
        </button>

        <button
          type="submit"
          disabled={loading || saving || uploadingImage}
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
            cursor: loading || saving || uploadingImage ? 'not-allowed' : 'pointer',
            opacity: loading || saving || uploadingImage ? 0.65 : 1,
          }}
        >
          <IoSaveOutline size={17} />
          <span>{saving ? 'Saving...' : 'Save Limited Time Offer'}</span>
        </button>
      </div>
    </form>
  )
}

