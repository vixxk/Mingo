const {
  withAndroidManifest,
  withMainApplication,
  withAndroidStyles,
  withDangerousMod,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Native classes registered by this plugin
const DEFAULT_ANDROID_PACKAGE = 'com.talkmingo.app';
// TukTuk package: const DEFAULT_ANDROID_PACKAGE = 'com.tuktuk.mobile';
const ACTIVITY_CLASS = '.IncomingCallActivity';
const FG_SERVICE_CLASS = '.CallForegroundService';

const getAndroidPackage = (config) => config.android?.package || DEFAULT_ANDROID_PACKAGE;
const getServiceClass = (config) =>
  `${getAndroidPackage(config)}.notification.IncomingCallNotificationService`;
const getModuleMarker = (config) =>
  `add(${getAndroidPackage(config)}.IncomingCallPackage())`;

// Kotlin sources shipped with the plugin — copied into the Android project at
// prebuild time so they survive `expo prebuild` regenerating the android/ dir.
const KOTLIN_SOURCE_DIR = path.join(__dirname, 'incoming-call', 'android');

// Bundled ringtone used by the native call card (copied to res/raw). It is the
// same asset the in-app popup already plays in the foreground.
const RINGTONE_SOURCE = path.join(__dirname, '..', 'assets', 'sounds', 'incoming-call.wav');

const REQUIRED_PERMISSIONS = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.WAKE_LOCK',
];

const KOTLIN_FILES = [
  'IncomingCallNotifications.kt',
  'IncomingCallModule.kt',
  'IncomingCallPackage.kt',
  'IncomingCallActivity.kt',
  'CallForegroundService.kt',
];

const withIncomingCallManifest = (config) =>
  withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;

    // ── Permissions ──────────────────────────────────────────────
    if (!Array.isArray(manifest['uses-permission'])) {
      manifest['uses-permission'] = [];
    }
    const existingPerms = manifest['uses-permission'].map((p) => p.$ && p.$['android:name']);
    REQUIRED_PERMISSIONS.forEach((name) => {
      if (!existingPerms.includes(name)) {
        manifest['uses-permission'].push({ $: { 'android:name': name } });
      }
    });

    const app = Array.isArray(manifest.application) ? manifest.application[0] : null;
    if (!app) return config;

    // ── OneSignal Notification Service Extension registration ────
    const serviceClass = getServiceClass(config);
    if (!Array.isArray(app['meta-data'])) app['meta-data'] = [];
    const existingServiceMeta = app['meta-data'].find(
      (m) => m.$ && m.$['android:name'] === 'com.onesignal.NotificationServiceExtension'
    );
    if (existingServiceMeta) {
      existingServiceMeta.$['android:value'] = serviceClass;
    } else {
      app['meta-data'].push({
        $: {
          'android:name': 'com.onesignal.NotificationServiceExtension',
          'android:value': serviceClass,
        },
      });
    }

    // ── Full-screen incoming-call activity ───────────────────────
    if (!Array.isArray(app.activity)) app.activity = [];
    const existingActivities = app.activity.map((a) => a.$ && a.$['android:name']);
    if (!existingActivities.includes(ACTIVITY_CLASS)) {
      app.activity.push({
        $: {
          'android:name': ACTIVITY_CLASS,
          'android:exported': 'false',
          'android:launchMode': 'singleTop',
          'android:theme': '@style/Theme.App.IncomingCall',
          'android:screenOrientation': 'portrait',
          'android:configChanges':
            'keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode',
          'android:showWhenLocked': 'true',
          'android:turnScreenOn': 'true',
          'android:excludeFromRecents': 'true',
        },
      });
    }

    // ── Call foreground service (keeps Agora alive in background) ─
    if (!Array.isArray(app.service)) app.service = [];
    const existingServices = app.service.map((s) => s.$ && s.$['android:name']);
    if (!existingServices.includes(FG_SERVICE_CLASS)) {
      app.service.push({
        $: {
          'android:name': FG_SERVICE_CLASS,
          'android:exported': 'false',
          'android:foregroundServiceType': 'microphone',
        },
      });
    }

    return config;
  });

const withIncomingCallMainApplication = (config) =>
  withMainApplication(config, (config) => {
    const moduleMarker = getModuleMarker(config);
    let contents = config.modResults.contents;
    if (contents.includes(moduleMarker)) return config;

    // Replace any previously registered IncomingCallPackage with the current package
    const existingPackageRegex = /add\([^)]*\.IncomingCallPackage\(\)\)/;
    if (existingPackageRegex.test(contents)) {
      contents = contents.replace(existingPackageRegex, moduleMarker);
    } else {
      const anchor = '// add(MyReactNativePackage())';
      if (contents.includes(anchor)) {
        contents = contents.replace(anchor, `${anchor}\n              ${moduleMarker}`);
      } else {
        // Fallback: register right inside the packages apply block
        contents = contents.replace(
          'PackageList(this).packages.apply {',
          `PackageList(this).packages.apply {\n              ${moduleMarker}`
        );
      }
    }
    config.modResults.contents = contents;
    return config;
  });

const withIncomingCallStyles = (config) =>
  withAndroidStyles(config, (config) => {
    // modResults is the parsed styles.xml object: { resources: { style: [...] } }
    const xml = config.modResults;
    if (!Array.isArray(xml?.resources?.style)) {
      xml.resources = xml.resources || {};
      xml.resources.style = [];
    }
    const styles = xml.resources.style;
    if (styles.some((s) => s.$ && s.$.name === 'Theme.App.IncomingCall')) return config;
    styles.push({
      $: { name: 'Theme.App.IncomingCall', parent: 'android:Theme.Translucent.NoTitleBar' },
      item: [
        { $: { name: 'android:windowBackground' }, _: '@android:color/transparent' },
        { $: { name: 'android:windowIsTranslucent' }, _: 'true' },
        { $: { name: 'android:windowNoTitle' }, _: 'true' },
        { $: { name: 'android:statusBarColor' }, _: '@android:color/transparent' },
      ],
    });
    config.modResults = xml;
    return config;
  });

const withIncomingCallSources = (config) =>
  withDangerousMod(config, ['android', async (config) => {
    const platformRoot = config.modRequest.platformProjectRoot;
    const androidPackage = getAndroidPackage(config);
    const javaDir = path.join(platformRoot, 'app', 'src', 'main', 'java', ...androidPackage.split('.'));
    const notifDir = path.join(javaDir, 'notification');
    const rawDir = path.join(platformRoot, 'app', 'src', 'main', 'res', 'raw');

    fs.mkdirSync(notifDir, { recursive: true });
    fs.mkdirSync(rawDir, { recursive: true });

    // Kotlin sources (rewrite package declaration dynamically so switching android.package in app.json works seamlessly)
    const rewriteKotlinPackage = (content) =>
      content
        .replace(/^package\s+[a-zA-Z0-9_.]+(\.notification)?/m, (_, sub) => `package ${androidPackage}${sub || ''}`)
        .replace(/^import\s+[a-zA-Z0-9_.]+\.IncomingCallNotifications/m, `import ${androidPackage}.IncomingCallNotifications`);

    for (const file of KOTLIN_FILES) {
      const src = path.join(KOTLIN_SOURCE_DIR, file);
      if (fs.existsSync(src)) {
        const content = rewriteKotlinPackage(fs.readFileSync(src, 'utf8'));
        fs.writeFileSync(path.join(javaDir, file), content, 'utf8');
      }
    }
    const serviceSrc = path.join(KOTLIN_SOURCE_DIR, 'notification', 'IncomingCallNotificationService.kt');
    if (fs.existsSync(serviceSrc)) {
      const content = rewriteKotlinPackage(fs.readFileSync(serviceSrc, 'utf8'));
      fs.writeFileSync(path.join(notifDir, 'IncomingCallNotificationService.kt'), content, 'utf8');
    }

    // Ringtone resource
    if (fs.existsSync(RINGTONE_SOURCE)) {
      fs.copyFileSync(RINGTONE_SOURCE, path.join(rawDir, 'incoming_ringtone.wav'));
    }

    // Logo resource — TalkMingo active; TukTuk fallback commented/preserved
    const isTukTuk = androidPackage.includes('tuktuk');
    let LOGO_SOURCE = isTukTuk
      ? path.join(__dirname, '..', 'images', 'tuktuk_horizontal.png')
      : path.join(__dirname, '..', 'images', 'TalkMingo Splash Text.png');
    if (!fs.existsSync(LOGO_SOURCE)) {
      LOGO_SOURCE = path.join(__dirname, '..', 'images', 'Mingo Splash Text.png');
    }
    // TukTuk logo sources preserved:
    // path.join(__dirname, '..', 'images', 'tuktuk_horizontal.png')
    // path.join(__dirname, '..', 'images', 'tuktuk_logo.png')
    const drawableDir = path.join(platformRoot, 'app', 'src', 'main', 'res', 'drawable');
    if (!fs.existsSync(drawableDir)) fs.mkdirSync(drawableDir, { recursive: true });
    if (fs.existsSync(LOGO_SOURCE)) {
      fs.copyFileSync(LOGO_SOURCE, path.join(drawableDir, 'mingo_logo.png'));
      // Preserve TukTuk drawable copy when TukTuk logo exists
      const tuktukLogoSrc = path.join(__dirname, '..', 'images', 'tuktuk_horizontal.png');
      if (fs.existsSync(tuktukLogoSrc)) {
        fs.copyFileSync(tuktukLogoSrc, path.join(drawableDir, 'tuktuk_logo.png'));
      } else {
        fs.copyFileSync(LOGO_SOURCE, path.join(drawableDir, 'tuktuk_logo.png'));
      }
    }

    return config;
  }]);

const withIncomingCall = (config) => {
  config = withIncomingCallManifest(config);
  config = withIncomingCallMainApplication(config);
  config = withIncomingCallStyles(config);
  config = withIncomingCallSources(config);
  return config;
};

module.exports = withIncomingCall;
