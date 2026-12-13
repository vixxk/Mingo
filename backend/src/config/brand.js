// ============================================================================
// BRAND CONFIGURATION — Switch conveniently between TalkMingo and TukTuk
// ============================================================================
// Active brand: TalkMingo (com.talkmingo.app)
// To switch back to TukTuk: comment out the TalkMingo block and uncomment TukTuk.
// ============================================================================

// --- ACTIVE: TalkMingo ---
const BRAND = {
  key: 'talkmingo',
  name: 'TalkMingo',
  upperName: 'TALKMINGO',
  bannerTitle: 'MINGO API SERVER',
  apiName: 'TalkMingo API',
  supportName: 'TalkMingo Support',
  defaultUserName: 'TalkMingo User',
  defaultMemberName: 'TalkMingo Member',
  packageName: 'com.talkmingo.app',
  supportEmail: 'support@talkmingo.com',
  adminEmailDefault: 'admin@talkmingo.com',
  legacyAdminEmails: ['admin@talkmingo.com', 'admin@mingo.com', 'mingo@admin.com', 'admin@tuktuk.com', 'tuktuk@admin.com'],
  apiBaseFallback: 'https://backend.themingo.app/api',
  webBaseUrl: 'https://www.talkmingo.com',
  apiWebBaseUrl: 'https://api.talkmingo.com',
  tokenStorageKey: 'mingo_temp_token',
  testDbPrefix: 'mingo',
};

/* --- COMMENTED: TukTuk (uncomment below & comment TalkMingo above to switch) ---
const BRAND = {
  key: 'tuktuk',
  name: 'TukTuk',
  upperName: 'TUKTUK',
  bannerTitle: 'TUKTUK API SERVER',
  apiName: 'TukTuk API',
  supportName: 'TukTuk Support',
  defaultUserName: 'TukTuk User',
  defaultMemberName: 'TukTuk Member',
  packageName: 'com.tuktuk.mobile', // legacy: 'com.tuktuk.app'
  supportEmail: 'support@tuktuk.com',
  adminEmailDefault: 'admin@tuktuk.com',
  legacyAdminEmails: ['admin@tuktuk.com', 'tuktuk@admin.com', 'admin@mingo.com', 'mingo@admin.com'],
  apiBaseFallback: 'https://backend.tuktuk.app/api',
  webBaseUrl: 'https://www.tuktuk.com',
  apiWebBaseUrl: 'https://api.talkmingo.com',
  tokenStorageKey: 'tuktuk_temp_token',
  testDbPrefix: 'tuktuk',
};
*/

module.exports = BRAND;

