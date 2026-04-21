const crypto = require('crypto');

const APPLE_PAY_AUTH_TTL_MS = 15 * 60 * 1000;
const supportedNetworks = new Map([
  ['amex', 'American Express'],
  ['american express', 'American Express'],
  ['discover', 'Discover'],
  ['mastercard', 'Mastercard'],
  ['master card', 'Mastercard'],
  ['visa', 'Visa']
]);

const normalizeCurrency = (value) => String(value || 'USD').trim().toUpperCase();

const normalizeNetwork = (value) => {
  const normalizedValue = String(value || '').trim().toLowerCase();
  return supportedNetworks.get(normalizedValue) || '';
};

const extractDisplayLast4 = (value) => {
  const match = String(value || '').match(/(\d{4})(?!.*\d)/);
  return match ? match[1] : '';
};

const stringifyPaymentData = (paymentData) => {
  if (!paymentData) {
    return '';
  }

  return typeof paymentData === 'string' ? paymentData : JSON.stringify(paymentData);
};

const buildPaymentDigest = (paymentData) => (
  crypto.createHash('sha256').update(stringifyPaymentData(paymentData)).digest('hex')
);

const createApplePayProcessor = () => {
  const pendingAuthorizations = new Map();

  const pruneExpiredAuthorizations = () => {
    const now = Date.now();

    for (const [authorizationId, authorization] of pendingAuthorizations.entries()) {
      if (authorization.expiresAt <= now || authorization.used) {
        pendingAuthorizations.delete(authorizationId);
      }
    }
  };

  const authorize = ({ payment, total, currency = 'USD' }) => {
    pruneExpiredAuthorizations();

    if (!payment || typeof payment !== 'object') {
      return { valid: false, message: 'Apple Pay payment payload is missing.' };
    }

    if (typeof total !== 'number' || total <= 0) {
      return { valid: false, message: 'Apple Pay total must be a positive number.' };
    }

    const paymentToken = payment.token;
    const paymentData = paymentToken?.paymentData;
    const paymentMethod = payment.paymentMethod || {};
    const network = normalizeNetwork(paymentMethod.network);
    const paymentDigest = buildPaymentDigest(paymentData);

    if (!paymentData || !paymentDigest) {
      return { valid: false, message: 'Apple Pay payment token is missing payment data.' };
    }

    if (!network) {
      return { valid: false, message: 'Apple Pay network is missing or unsupported.' };
    }

    const authorizationId = `ap_${crypto.randomBytes(12).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const expiresAt = Date.now() + APPLE_PAY_AUTH_TTL_MS;
    const tokenLast4 = extractDisplayLast4(paymentMethod.displayName) || paymentDigest.slice(-4);
    const authorization = {
      authorizationId,
      createdAt,
      expiresAt,
      used: false,
      amount: total,
      currency: normalizeCurrency(currency),
      network,
      tokenLast4,
      paymentMethod: 'Apple Pay',
      paymentMethodDisplayName: paymentMethod.displayName || 'Apple Pay',
      processor: 'lost-fyles-apple-pay-demo',
      processorReference: `apref_${paymentDigest.slice(0, 18)}`,
      tokenSignature: paymentToken.signature || '',
      tokenVersion: paymentToken.version || '',
      paymentDigest
    };

    pendingAuthorizations.set(authorizationId, authorization);

    return {
      valid: true,
      authorized: true,
      authorizationId,
      createdAt,
      expiresAt: new Date(expiresAt).toISOString(),
      network,
      tokenLast4,
      paymentMethod: authorization.paymentMethod,
      paymentMethodDisplayName: authorization.paymentMethodDisplayName,
      processor: authorization.processor,
      processorReference: authorization.processorReference,
      verificationChecklist: {
        tokenPresent: true,
        paymentMethodPresent: true,
        processorAuthorized: true
      }
    };
  };

  const consumeAuthorization = ({ authorizationId, total, currency = 'USD' }) => {
    pruneExpiredAuthorizations();

    const authorization = pendingAuthorizations.get(String(authorizationId || '').trim());

    if (!authorization) {
      return { valid: false, message: 'Apple Pay authorization was not found or has expired.' };
    }

    if (authorization.used) {
      pendingAuthorizations.delete(authorization.authorizationId);
      return { valid: false, message: 'Apple Pay authorization has already been used.' };
    }

    const normalizedCurrency = normalizeCurrency(currency);

    if (Math.abs(authorization.amount - total) > 0.01 || authorization.currency !== normalizedCurrency) {
      return { valid: false, message: 'Apple Pay authorization does not match the submitted order total.' };
    }

    authorization.used = true;
    pendingAuthorizations.delete(authorization.authorizationId);

    return {
      valid: true,
      network: authorization.network,
      paymentMethod: authorization.paymentMethod,
      paymentMethodDisplayName: authorization.paymentMethodDisplayName,
      last4: authorization.tokenLast4,
      authorizationId: authorization.authorizationId,
      processor: authorization.processor,
      processorReference: authorization.processorReference,
      paymentStatus: 'authorized',
      verificationChecklist: {
        processorAuthorized: true,
        amountLocked: true,
        tokenPresent: true
      },
      paymentResponse: {
        authorizationId: authorization.authorizationId,
        processor: authorization.processor,
        processorReference: authorization.processorReference,
        paymentMethodDisplayName: authorization.paymentMethodDisplayName,
        tokenSignature: authorization.tokenSignature,
        tokenVersion: authorization.tokenVersion,
        paymentDigest: authorization.paymentDigest
      }
    };
  };

  return {
    authorize,
    consumeAuthorization
  };
};

module.exports = {
  createApplePayProcessor
};
