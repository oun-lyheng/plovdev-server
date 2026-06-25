const express = require('express');
const router = express.Router();
const { createPayment, checkoutTransactions, handlePaymentWebhook, createPaymentIntent, handleStripeWebhook } = require("../controller/Payments.controller");
const { authenticateToken } = require("../middlewares/authMiddleware");
const { webhookLimiter } = require("../middlewares/rateLimits");

router.post("/payments/initiate", authenticateToken, /* #swagger.tags = ['Payment'] */ createPayment);
router.get("/payments/check-status/:tranId", authenticateToken, /* #swagger.tags = ['Payment'] */ checkoutTransactions);
router.post("/payments/webhook", webhookLimiter, /* #swagger.tags = ['Payment'] */ handlePaymentWebhook);
router.post("/payments/stripe-webhook", webhookLimiter, /* #swagger.tags = ['Payment'] */ handleStripeWebhook);
router.post("/create-payment-intent", authenticateToken, /* #swagger.tags = ['Payment'] */ createPaymentIntent);

module.exports = router;
