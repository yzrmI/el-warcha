const express = require('express');
const { authenticate } = require('../middleware/auth');
const authController = require('../controllers/authController');

const router = express.Router();

router.use(authenticate);

router.get('/me', authController.getMe);
router.patch('/me', authController.updateMe);
router.delete('/me', authController.deleteMe);

module.exports = router;
