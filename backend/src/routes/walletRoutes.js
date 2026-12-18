const express = require('express');
const router = express.Router();
const WalletController = require('../controllers/walletController');
const { authenticate } = require('../middlewares/auth');

router.get('/balance', authenticate, WalletController.getBalance);
router.get('/check-balance', authenticate, WalletController.checkBalance);
router.get('/promo-config', authenticate, WalletController.getPromoConfig);
router.get('/packages', authenticate, WalletController.getPackages);
router.post('/purchase', authenticate, WalletController.purchaseCoins);
router.post('/google-play/verify', authenticate, WalletController.purchaseCoins);
router.post('/spend', authenticate, WalletController.spendCoins);
router.post('/google-play/rtdn', WalletController.handleGooglePlayRtdn);
router.get('/transactions', authenticate, WalletController.getTransactions);

module.exports = router;
