// ============================================================================
// BRAND CONFIGURATION — Switch conveniently between TalkMingo and TukTuk
// ============================================================================
// Active brand: TalkMingo (com.talkmingo.app)
// To switch back to TukTuk:
//   1. Comment out the ACTIVE TalkMingo block below and uncomment the TukTuk block.
//   2. Switch `app.config.js` (or `app.json`) + `plugins/withIncomingCall.js` / Android configs.
// ============================================================================

// --- ACTIVE: TalkMingo ---
export const BRAND = {
  key: 'talkmingo',
  name: 'TalkMingo',
  upperName: 'TALKMINGO',
  defaultUserName: 'TalkMingo User',
  supportName: 'TalkMingo Support',
  supportUpper: 'TALKMINGO SUPPORT',
  matesTitle: 'TalkMingo Mates',
  modeTitle: 'TalkMingo Mode',
  slug: 'frontend',
  scheme: 'talkmingo',
  androidPackage: 'com.talkmingo.app',
  iosBundleId: 'com.vixxk.mingo',
  supportEmail: 'support@talkmingo.com',
  webBaseUrl: 'https://www.talkmingo.com',
  apiWebBaseUrl: 'https://api.talkmingo.com',
  privacyUrl: 'https://api.talkmingo.com/privacy-policy',
  termsUrl: 'https://api.talkmingo.com/terms',
  guidelinesUrl: 'https://www.talkmingo.com/community-guidelines',
  safetyUrl: 'https://www.talkmingo.com/safety-center',
  refundUrl: 'https://www.talkmingo.com/refund-policy',
  splashLogo: require('../images/TalkMingo Splash Text.png'),
  brandLogo: require('../images/talkmingo_logo.png'),
};

/* --- COMMENTED: TukTuk (uncomment below & comment TalkMingo above to switch) ---
export const BRAND = {
  key: 'tuktuk',
  name: 'TukTuk',
  upperName: 'TUKTUK',
  defaultUserName: 'TukTuk User',
  supportName: 'TukTuk Support',
  supportUpper: 'TUKTUK SUPPORT',
  matesTitle: 'TukTuk Mates',
  modeTitle: 'TukTuk Mode',
  slug: 'tuktuk',
  scheme: 'tuktuk',
  androidPackage: 'com.tuktuk.mobile', // legacy: 'com.tuktuk.app'
  iosBundleId: 'com.vixxk.tuktuk',
  supportEmail: 'support@tuktuk.com',
  webBaseUrl: 'https://www.tuktuk.com',
  apiWebBaseUrl: 'https://api.talkmingo.com',
  privacyUrl: 'https://api.talkmingo.com/privacy-policy',
  termsUrl: 'https://api.talkmingo.com/terms',
  guidelinesUrl: 'https://www.tuktuk.com/community-guidelines',
  safetyUrl: 'https://www.tuktuk.com/safety-center',
  refundUrl: 'https://www.tuktuk.com/refund-policy',
  splashLogo: require('../images/tuktuk_horizontal.png'),
  brandLogo: require('../images/tuktuk_logo.png'),
};
*/

export default BRAND;

