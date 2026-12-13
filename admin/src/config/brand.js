// ============================================================================
// BRAND CONFIGURATION — Switch conveniently between TalkMingo and TukTuk
// ============================================================================
// Active brand: TalkMingo
// To switch back to TukTuk: comment out TalkMingo and uncomment TukTuk.
// ============================================================================

// --- ACTIVE: TalkMingo ---
export const BRAND = {
  key: 'talkmingo',
  name: 'TalkMingo',
  upperName: 'TALKMINGO',
  adminTitle: 'TalkMingo Admin',
  adminPanelTitle: 'TalkMingo Admin Panel',
  supportName: 'TalkMingo Support',
  supportUpper: 'TALKMINGO SUPPORT',
  analyticsTitle: 'TalkMingo Analytics Report',
  exportPrefix: 'TalkMingo',
  analyticsSlug: 'talkmingo',
  logoSrc: '/logo.png', // TalkMingo logo (TukTuk logo kept at /tuktuk_logo.png)
};

/* --- COMMENTED: TukTuk (uncomment below & comment TalkMingo above to switch) ---
export const BRAND = {
  key: 'tuktuk',
  name: 'TukTuk',
  upperName: 'TUKTUK',
  adminTitle: 'TukTuk Admin',
  adminPanelTitle: 'TukTuk Admin Panel',
  supportName: 'TukTuk Support',
  supportUpper: 'TUKTUK SUPPORT',
  analyticsTitle: 'TukTuk Analytics Report',
  exportPrefix: 'TukTuk',
  analyticsSlug: 'tuktuk',
  logoSrc: '/tuktuk_logo.png',
};
*/

export default BRAND;

