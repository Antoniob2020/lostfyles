export const invalidCardholderNameMessage = 'Enter the cardholder name exactly as it appears on the card.';
export const invalidCardNumberMessage = 'Enter a valid 16-digit Visa or Mastercard card number.';
export const invalidExpiryMessage = 'Enter a valid future expiration date in MM/YY format.';
export const invalidCvvMessage = 'Enter the 3-digit security code from the back of the card.';
export const activeFundsConfirmationMessage = 'Confirm the card is linked to an active account with enough available funds.';
export const onlineTransactionsConfirmationMessage = 'Confirm online or card-not-present transactions are enabled for this card.';
export const cardUnlockConfirmationMessage = 'Confirm the card is unlocked and available for real-time bank approval.';

export const normalizeCardNumber = (value) => String(value || '').replace(/\D/g, '').slice(0, 16);

export const formatCardNumberInput = (value) => (
  normalizeCardNumber(value).replace(/(\d{4})(?=\d)/g, '$1 ').trim()
);

export const normalizeSecurityCode = (value) => String(value || '').replace(/\D/g, '').slice(0, 3);

export const formatExpiryInput = (value) => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 4);

  if (digits.length <= 2) {
    return digits;
  }

  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
};

export const detectCardNetwork = (value) => {
  const digits = normalizeCardNumber(value);

  if (/^4\d{15}$/.test(digits)) {
    return 'Visa';
  }

  if (/^(5[1-5]\d{14}|2(?:2(?:2[1-9]|[3-9]\d)|[3-6]\d{2}|7(?:[01]\d|20))\d{12})$/.test(digits)) {
    return 'Mastercard';
  }

  return '';
};

const passesLuhnCheck = (value) => {
  const digits = normalizeCardNumber(value);

  if (digits.length !== 16) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;

  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);

    if (shouldDouble) {
      digit *= 2;

      if (digit > 9) {
        digit -= 9;
      }
    }

    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
};

const isValidCardholderName = (value) => {
  const normalizedName = String(value || '').trim();

  if (!/^[A-Za-z][A-Za-z .'-]{1,78}$/.test(normalizedName)) {
    return false;
  }

  return (normalizedName.match(/[A-Za-z]/g) || []).length >= 2;
};

const parseExpiry = (value) => {
  const match = String(value || '').trim().match(/^(\d{2})\s*\/\s*(\d{2}|\d{4})$/);

  if (!match) {
    return null;
  }

  const month = Number(match[1]);
  const year = Number(match[2].length === 2 ? `20${match[2]}` : match[2]);

  if (month < 1 || month > 12) {
    return null;
  }

  return { month, year, display: `${String(month).padStart(2, '0')}/${String(year).slice(-2)}` };
};

const isFutureExpiry = (value) => {
  const parsed = parseExpiry(value);

  if (!parsed) {
    return null;
  }

  const expiryCutoff = new Date(parsed.year, parsed.month, 0, 23, 59, 59, 999);

  if (Number.isNaN(expiryCutoff.getTime()) || expiryCutoff < new Date()) {
    return null;
  }

  return parsed.display;
};

export const isApplePaySupported = () => {
  if (typeof window === 'undefined') return false;
  const ApplePaySession = window.ApplePaySession;
  return !!(ApplePaySession && ApplePaySession.supportsVersion?.(4) && ApplePaySession.canMakePayments?.());
};


export const mockValidateApplePayToken = (paymentToken) => {
  if (!paymentToken || typeof paymentToken !== 'object') {
    return { valid: false, message: 'Invalid Apple Pay token.' };
  }

  // Mock: check token.paymentData exists
  if (!paymentToken.paymentData) {
    return { valid: false, message: 'Missing payment data.' };
  }

  // Mock extract last4 from paymentData (versioned data, simplified)
  const mockLast4 = '4242'; // Demo Visa-like
  const mockNetwork = 'Visa'; // Apple Pay tokens decrypt to networks

  return {
    valid: true,
    network: mockNetwork,
    tokenLast4: mockLast4,
    tokenData: paymentToken.paymentData,
    verificationChecklist: {
      tokenValid: true,
      deviceApproved: true
    }
  };
};

export const validatePaymentVerification = (payment) => {
  // Handle Apple Pay
  if (payment.applePay) {
    return mockValidateApplePayToken(payment.applePay.token);
  }

  // Existing card validation
  if (!isValidCardholderName(payment.cardholderName)) {
    return { valid: false, message: invalidCardholderNameMessage };
  }

  const cardNumber = normalizeCardNumber(payment.cardNumber);
  const network = detectCardNetwork(cardNumber);

  if (!network || !passesLuhnCheck(cardNumber)) {
    return { valid: false, message: invalidCardNumberMessage };
  }

  const expiry = isFutureExpiry(payment.expiry);

  if (!expiry) {
    return { valid: false, message: invalidExpiryMessage };
  }

  if (!/^\d{3}$/.test(normalizeSecurityCode(payment.cvv))) {
    return { valid: false, message: invalidCvvMessage };
  }

  if (!payment.activeFundsConfirmed) {
    return { valid: false, message: activeFundsConfirmationMessage };
  }

  if (!payment.onlineTransactionsConfirmed) {
    return { valid: false, message: onlineTransactionsConfirmationMessage };
  }

  if (!payment.cardUnlockedConfirmed) {
    return { valid: false, message: cardUnlockConfirmationMessage };
  }

  return {
    valid: true,
    network,
    expiry,
    cardholderName: String(payment.cardholderName || '').trim(),
    last4: cardNumber.slice(-4),
    verificationChecklist: {
      activeFundsConfirmed: true,
      onlineTransactionsConfirmed: true,
      cardUnlockedConfirmed: true
    }
  };
};

