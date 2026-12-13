// ============================================================================
// Expo App Config Wrapper — Convenient Brand Switch (TalkMingo <-> TukTuk)
// ============================================================================
// Active config comes from app.json (TalkMingo / com.talkmingo.app).
// JSON does not support comments, so all TukTuk app.json overrides are kept
// right here. To switch back to TukTuk, set USE_TUKTUK = true (or uncomment
// the TukTuk block) and rebuild native projects (`npx expo prebuild --clean`).
// ============================================================================

const USE_TUKTUK = false; // Set to true to switch app config to TukTuk

/* --- COMMENTED: Previous TalkMingo EAS account values preserved for switching ---
const PREVIOUS_TALKMINGO_EAS = {
  owner: 'talkmingo',
  easProjectId: '50c7177e-a133-4798-b262-5297a51b5b87',
};
*/

/* --- COMMENTED: TukTuk app.json values preserved for quick switching ---
const TUKTUK_CONFIG = {
  name: 'TukTuk',
  slug: 'tuktuk',
  scheme: 'tuktuk',
  iosBundleIdentifier: 'com.vixxk.tuktuk',
  androidPackage: 'com.tuktuk.mobile', // legacy: 'com.tuktuk.app'
  androidVersionCode: 1,
  cameraPermission: 'Allow TukTuk to access your camera for video calls.',
  microphonePermission: 'Allow TukTuk to access your microphone for audio and video calls.',
  oneSignalExtensionBundleId: 'com.vixxk.tuktuk.OneSignalNotificationServiceExtension',
  oneSignalAppGroup: 'group.com.vixxk.tuktuk.onesignal',
  easProjectId: '0c947714-f505-438b-a339-78e58283ba34',
  owner: 'vixxk',
};
*/

module.exports = ({ config }) => {
  if (!USE_TUKTUK) {
    return config;
  }

  return {
    ...config,
    name: 'TukTuk',
    slug: 'tuktuk',
    scheme: 'tuktuk',
    owner: 'vixxk',
    ios: {
      ...config.ios,
      bundleIdentifier: 'com.vixxk.tuktuk',
    },
    android: {
      ...config.android,
      package: 'com.tuktuk.mobile',
      versionCode: 1,
    },
    plugins: (config.plugins || []).map((plugin) => {
      if (Array.isArray(plugin) && plugin[0] === 'expo-camera') {
        return [
          'expo-camera',
          {
            cameraPermission: 'Allow TukTuk to access your camera for video calls.',
            microphonePermission: 'Allow TukTuk to access your microphone for audio and video calls.',
          },
        ];
      }
      return plugin;
    }),
    extra: {
      ...config.extra,
      eas: {
        ...config.extra?.eas,
        projectId: '0c947714-f505-438b-a339-78e58283ba34',
        build: {
          ...config.extra?.eas?.build,
          experimental: {
            ...config.extra?.eas?.build?.experimental,
            ios: {
              ...config.extra?.eas?.build?.experimental?.ios,
              appExtensions: [
                {
                  targetName: 'OneSignalNotificationServiceExtension',
                  bundleIdentifier: 'com.vixxk.tuktuk.OneSignalNotificationServiceExtension',
                  entitlements: {
                    'com.apple.security.application-groups': [
                      'group.com.vixxk.tuktuk.onesignal',
                    ],
                  },
                },
              ],
            },
          },
        },
      },
    },
  };
};

