const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const BRAND = require('./brand');

module.exports = {
  port: parseInt(process.env.PORT, 10) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',

  mongo: {
    uri: process.env.MONGO_URI,
  },

  redis: {
    url: process.env.REDIS_URL,
  },

  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  zego: {
    appId: parseInt(process.env.ZEGO_APP_ID, 10) || 0,
    appSign: process.env.ZEGO_APP_SIGN || '',
  },

  agora: {
    appId: process.env.AGORA_APP_ID || '',
    appCertificate: process.env.AGORA_APP_CERTIFICATE || '',
  },

  fast2sms: {
    apiKey: process.env.FAST2SMS_API_KEY || '',
    otpId: process.env.FAST2SMS_OTP_ID || '',
  },

  test: {
    adminPhone: process.env.TEST_ADMIN_PHONE,
    adminEmail: process.env.ADMIN_EMAIL || process.env.TEST_ADMIN_EMAIL || BRAND.adminEmailDefault,
    // TukTuk: adminEmail: process.env.ADMIN_EMAIL || process.env.TEST_ADMIN_EMAIL || 'admin@tuktuk.com',
    adminOtp: process.env.ADMIN_PASSCODE || process.env.TEST_ADMIN_OTP || '0000',
    adminPasscode: process.env.ADMIN_PASSCODE || process.env.TEST_ADMIN_OTP || '0000',
    listenerPhone: process.env.TEST_LISTENER_PHONE,
    listenerOtp: process.env.TEST_LISTENER_OTP,
  },
};
