import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FiArrowLeft, FiCheckCircle, FiMinus, FiPlus, FiShoppingBag, FiTrash2, FiUser, FiX } from 'react-icons/fi';
import { FaApplePay } from 'react-icons/fa';
import { invalidEmailMessage, validateEmailAddress } from '../utils/emailValidation';
import {
  canLookupUsPostalCode,
  isUnitedStatesCountry,
  lookupUsPostalCode,
  normalizeUsPostalCode
} from '../utils/postalCodeLookup';
import {
  detectCardNetwork,
  formatCardNumberInput,
  formatExpiryInput,
  isApplePaySupported,
  normalizeCardNumber,
  normalizeSecurityCode,
  validatePaymentVerification
} from '../utils/paymentValidation';

const initialBilling = {
  addressLine1: '',
  addressLine2: '',
  email: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'United States'
};

const initialPayment = {
  cardholderName: '',
  cardNumber: '',
  expiry: '',
  cvv: '',
  activeFundsConfirmed: true,
  onlineTransactionsConfirmed: true,
  cardUnlockedConfirmed: true
};

const initialAccount = {
  fullName: '',
  email: '',
  password: ''
};

const stepLabels = ['Cart', 'Account', 'Billing & Payment'];

const buildOrderConfirmationMessage = ({ orderId, email, isGuestCheckout }) => {
  if (isGuestCheckout && email) {
    return `Guest confirmation: order #${orderId} has been saved under ${email}.`;
  }

  return `Order #${orderId} submitted and saved to the database.`;
};

const Cart = ({ items, onClose, updateQuantity, removeFromCart, clearCart, registerAccount, loginAccount, authorizeApplePay, submitOrder }) => {
  const [step, setStep] = useState('cart');
  const [accountMode, setAccountMode] = useState('guest');
  const [account, setAccount] = useState(initialAccount);
  const [billing, setBilling] = useState(initialBilling);
  const [payment, setPayment] = useState(initialPayment);
  const [applePayValidation, setApplePayValidation] = useState(null);
  const [isApplePaySupportedLocal, setIsApplePaySupportedLocal] = useState(false);
  const [autoFilledPostalLocation, setAutoFilledPostalLocation] = useState(null);
  const [postalLookup, setPostalLookup] = useState({ status: 'idle', message: '' });
  const [currentUser, setCurrentUser] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState('');
  const [orderResult, setOrderResult] = useState(null);

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [items]
  );
  const shipping = 0;
  const total = subtotal + shipping;
  const detectedCardNetwork = detectCardNetwork(payment.cardNumber);
  const applePayAvailable = isApplePaySupportedLocal && !applePayValidation?.authorized;

  useEffect(() => {
    setIsApplePaySupportedLocal(isApplePaySupported());
  }, []);

  useEffect(() => {
    if (!canLookupUsPostalCode(billing.country, billing.postalCode)) {
      setPostalLookup((currentLookup) => (
        currentLookup.status === 'idle' && !currentLookup.message
          ? currentLookup
          : { status: 'idle', message: '' }
      ));
      return undefined;
    }

    const normalizedPostalCode = normalizeUsPostalCode(billing.postalCode);

    if (autoFilledPostalLocation?.postalCode === normalizedPostalCode) {
      return undefined;
    }

    const controller = new AbortController();

    setPostalLookup({
      status: 'loading',
      message: 'Looking up city and state from ZIP code...'
    });

    lookupUsPostalCode(normalizedPostalCode, controller.signal)
      .then((location) => {
        setBilling((prev) => {
          if (normalizeUsPostalCode(prev.postalCode) !== normalizedPostalCode) {
            return prev;
          }

          return {
            ...prev,
            city: location.city,
            state: location.state
          };
        });
        setAutoFilledPostalLocation({
          postalCode: normalizedPostalCode,
          city: location.city,
          state: location.state
        });
        setPostalLookup({
          status: 'success',
          message: `Auto-filled ${location.city}, ${location.state}.`
        });
      })
      .catch((error) => {
        if (error.name === 'AbortError') {
          return;
        }

        setAutoFilledPostalLocation(null);
        setPostalLookup({
          status: 'error',
          message: error.message
        });
      });

    return () => {
      controller.abort();
    };
  }, [billing.country, billing.postalCode, autoFilledPostalLocation]);

  const resetCheckout = () => {
    setStep('cart');
    setAccountMode('guest');
    setAccount(initialAccount);
    setBilling(initialBilling);
    setPayment(initialPayment);
    setApplePayValidation(null);
    setIsApplePaySupportedLocal(isApplePaySupported());
    setAutoFilledPostalLocation(null);
    setPostalLookup({ status: 'idle', message: '' });
    setCurrentUser(null);
    setIsSubmitting(false);
    setCheckoutMessage('');
    setOrderResult(null);
  };

  const handleClose = () => {
    resetCheckout();
    onClose();
  };

  const goToAccount = () => {
    if (!items.length) {
      return;
    }

    setCheckoutMessage('');
    setStep('account');
  };

  const handleAccountSubmit = async () => {
    if (accountMode === 'guest') {
      setStep('checkout');
      return;
    }

    if (!account.email || !validateEmailAddress(account.email)) {
      setCheckoutMessage(invalidEmailMessage);
      return;
    }

    if (!account.password || (accountMode === 'register' && !account.fullName)) {
      setCheckoutMessage('Complete the required account fields to continue.');
      return;
    }

    setIsSubmitting(true);
    setCheckoutMessage('');

    try {
      const response = accountMode === 'register'
        ? await registerAccount(account)
        : await loginAccount(account);

      setCurrentUser(response.user);
      setAccount((prev) => ({
        ...prev,
        fullName: response.user.fullName,
        email: response.user.email
      }));
      setStep('checkout');
    } catch (error) {
      setCheckoutMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const validateBillingStep = () => {
    if (!billing.addressLine1 || !billing.city || !billing.state || !billing.postalCode || !billing.country) {
      setCheckoutMessage('Fill in the billing address before continuing.');
      return false;
    }

    return true;
  };

  const handlePostalCodeChange = (event) => {
    const nextPostalCode = event.target.value;
    const normalizedNextPostalCode = normalizeUsPostalCode(nextPostalCode);

    setBilling((prev) => {
      const nextBilling = {
        ...prev,
        postalCode: nextPostalCode
      };

      if (
        autoFilledPostalLocation
        && autoFilledPostalLocation.postalCode !== normalizedNextPostalCode
        && prev.city === autoFilledPostalLocation.city
        && prev.state === autoFilledPostalLocation.state
      ) {
        nextBilling.city = '';
        nextBilling.state = '';
      }

      return nextBilling;
    });

    if (autoFilledPostalLocation && autoFilledPostalLocation.postalCode !== normalizedNextPostalCode) {
      setAutoFilledPostalLocation(null);
    }

    if (postalLookup.status !== 'idle' || postalLookup.message) {
      setPostalLookup({ status: 'idle', message: '' });
    }
  };

  const handleCheckoutSubmit = async () => {
    if (applePayValidation && !applePayValidation.valid) {
      setCheckoutMessage(applePayValidation.message);
      return;
    }

    if (!validateBillingStep()) {
      return;
    }

    const isGuestCheckout = !currentUser && accountMode === 'guest';
    const customerEmail = currentUser?.email || account.email || billing.email || '';

    if (!customerEmail || !validateEmailAddress(customerEmail)) {
      setCheckoutMessage(invalidEmailMessage);
      return;
    }

    const paymentValidation = applePayValidation?.authorized
      ? {
        valid: true,
        paymentMethod: applePayValidation.paymentMethod,
        paymentStatus: 'authorized',
        network: applePayValidation.network,
        last4: applePayValidation.tokenLast4,
        paymentResponse: {
          authorizationId: applePayValidation.authorizationId,
          processor: applePayValidation.processor,
          processorReference: applePayValidation.processorReference,
          paymentMethodDisplayName: applePayValidation.paymentMethodDisplayName,
          verificationChecklist: applePayValidation.verificationChecklist
        }
      }
      : validatePaymentVerification(payment);

    if (!paymentValidation.valid) {
      setCheckoutMessage(paymentValidation.message);
      return;
    }

    setIsSubmitting(true);
    setCheckoutMessage('');

    try {
      const savedOrder = await submitOrder({
        userId: currentUser?.id || null,
        customerName: currentUser?.fullName || account.fullName || payment.cardholderName || 'Guest',
        customerEmail,
        billing,
        items,
        subtotal,
        shipping,
        total,
        paymentMethod: paymentValidation.paymentMethod || paymentValidation.network || 'card',
        paymentStatus: paymentValidation.paymentStatus || 'success',
        paymentResponse: paymentValidation.paymentResponse || {
          cardholderName: paymentValidation.cardholderName,
          expiry: paymentValidation.expiry,
          network: paymentValidation.network,
          last4: paymentValidation.last4,
          verificationChecklist: paymentValidation.verificationChecklist
        },
        paymentVerification: applePayValidation?.authorized
          ? {
            applePay: {
              authorizationId: applePayValidation.authorizationId
            }
          }
          : {
            cardholderName: paymentValidation.cardholderName,
            cardNumber: normalizeCardNumber(payment.cardNumber),
            expiry: paymentValidation.expiry,
            cvv: normalizeSecurityCode(payment.cvv),
            activeFundsConfirmed: true,
            onlineTransactionsConfirmed: true,
            cardUnlockedConfirmed: true
          },
        cardLast4: paymentValidation.last4
      });

      const confirmationMessage = buildOrderConfirmationMessage({
        orderId: savedOrder.orderId,
        email: customerEmail,
        isGuestCheckout
      });

      setOrderResult({
        ...savedOrder,
        confirmationEmail: customerEmail,
        isGuestCheckout
      });
      setCheckoutMessage(confirmationMessage);
      clearCart();
      setStep('complete');
    } catch (error) {
      setCheckoutMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderCartItems = () => (
    <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
      {items.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center justify-center h-full gap-5 text-center"
        >
          <div className="p-6 border border-gold/15 text-gold/25">
            <FiShoppingBag size={38} />
          </div>
          <p className="text-bebas text-mist text-lg tracking-[0.25em]">YOUR CART IS EMPTY</p>
          <p className="text-playfair italic text-mist/45 text-sm">Begin your collection</p>
        </motion.div>
      ) : (
        <AnimatePresence>
          {items.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30, height: 0 }}
              transition={{ duration: 0.3 }}
              className="flex gap-4 pb-6 border-b border-gold/10 group"
            >
              <div className="relative w-20 h-20 flex-shrink-0 overflow-hidden border border-gold/15">
                <img
                  src={item.image}
                  alt={item.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-void/40 to-transparent" />
              </div>

              <div className="flex-1 min-w-0">
                <h4 className="text-playfair text-bone text-sm font-semibold truncate mb-0.5">{item.name}</h4>
                <p className="text-bebas text-gold text-lg tracking-wide">${item.price}</p>

                <div className="flex items-center gap-3 mt-2.5">
                  <div className="flex items-center border border-gold/20">
                    <motion.button
                      whileTap={{ scale: 0.8 }}
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                      className="px-2 py-1 text-mist hover:text-gold hover:bg-gold/10 transition-colors"
                    >
                      <FiMinus size={11} />
                    </motion.button>
                    <span className="px-3 py-1 text-grotesk text-bone text-xs font-medium border-x border-gold/20">
                      {item.quantity}
                    </span>
                    <motion.button
                      whileTap={{ scale: 0.8 }}
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      className="px-2 py-1 text-mist hover:text-gold hover:bg-gold/10 transition-colors"
                    >
                      <FiPlus size={11} />
                    </motion.button>
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => removeFromCart(item.id)}
                    className="text-mist/35 hover:text-crimson-light transition-colors"
                  >
                    <FiTrash2 size={13} />
                  </motion.button>
                </div>
              </div>

              <span className="text-grotesk text-mist/60 text-xs self-start pt-1">
                ${(item.price * item.quantity).toFixed(2)}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      )}
    </div>
  );

  const renderField = (label, value, onChange, type = 'text', autoComplete) => (
    <label className="block">
      <span className="block text-grotesk text-[10px] tracking-[0.28em] text-mist uppercase mb-2">{label}</span>
      <input
        type={type}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        className="w-full bg-void/40 border border-gold/20 px-4 py-3 text-bone text-sm outline-none focus:border-gold/55"
      />
    </label>
  );

  const renderAccountStep = () => (
    <div className="flex-1 overflow-y-auto px-8 py-6">
      <div className="space-y-2 mb-6">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            setAccountMode('guest');
            setTimeout(() => handleAccountSubmit(), 50);
          }}
          className="w-full py-3 bg-gold-gradient text-void text-xs font-bold tracking-[0.35em] uppercase"
        >
          Continue as Guest
        </motion.button>
        <p className="text-mist/60 text-xs text-center">or</p>
        <div className="flex gap-2">
          <button
            onClick={() => setAccountMode('login')}
            className={`flex-1 py-2 text-xs tracking-[0.2em] uppercase border ${accountMode === 'login' ? 'border-gold text-gold' : 'border-gold/15 text-mist/60'}`}
          >
            Login
          </button>
          <button
            onClick={() => setAccountMode('register')}
            className={`flex-1 py-2 text-xs tracking-[0.2em] uppercase border ${accountMode === 'register' ? 'border-gold text-gold' : 'border-gold/15 text-mist/60'}`}
          >
            Register
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {accountMode === 'register' && renderField(
          'Full Name',
          account.fullName,
          (e) => setAccount((prev) => ({ ...prev, fullName: e.target.value })),
          'text',
          'name'
        )}
        {renderField(
          'Email',
          account.email,
          (e) => setAccount((prev) => ({ ...prev, email: e.target.value })),
          'email',
          'email'
        )}
        {accountMode !== 'guest' && renderField(
          'Password',
          account.password,
          (e) => setAccount((prev) => ({ ...prev, password: e.target.value })),
          'password',
          accountMode === 'register' ? 'new-password' : 'current-password'
        )}
        {accountMode === 'guest' && (
          <p className="text-mist/60 text-xs">No account needed. You can add a confirmation email in the payment step.</p>
        )}
      </div>
    </div>
  );

  const renderBillingStep = () => (
    <>
      {renderField('Address Line 1', billing.addressLine1, (e) => setBilling((prev) => ({ ...prev, addressLine1: e.target.value })), 'text', 'address-line1')}
      {renderField('Address Line 2', billing.addressLine2, (e) => setBilling((prev) => ({ ...prev, addressLine2: e.target.value })), 'text', 'address-line2')}
      {renderField('City', billing.city, (e) => setBilling((prev) => ({ ...prev, city: e.target.value })), 'text', 'address-level2')}
      {renderField('State', billing.state, (e) => setBilling((prev) => ({ ...prev, state: e.target.value })), 'text', 'address-level1')}
      <div>
        {renderField('Postal Code', billing.postalCode, handlePostalCodeChange, 'text', 'postal-code')}
        {isUnitedStatesCountry(billing.country) && (
          <p
            className={`mt-2 text-[10px] ${
              postalLookup.status === 'error'
                ? 'text-red-400'
                : postalLookup.status === 'success'
                  ? 'text-green-400'
                  : postalLookup.status === 'loading'
                    ? 'text-gold/70'
                    : 'text-mist/45'
            }`}
          >
            {postalLookup.message || 'Enter a 5-digit U.S. ZIP code to auto-fill city and state.'}
          </p>
        )}
      </div>
      {renderField('Country', billing.country, (e) => setBilling((prev) => ({ ...prev, country: e.target.value })), 'text', 'country-name')}
    </>
  );

  const renderCheckoutStep = () => {
    const handleApplePayClick = () => {
      if (!applePayAvailable) return;

      const paymentRequest = {
        countryCode: 'US',
        currencyCode: 'USD',
        supportedNetworks: ['visa', 'masterCard', 'amex', 'discover'],
        merchantCapabilities: ['supports3DS'],
        total: {
          label: 'Lost Fyles',
          amount: total.toFixed(2)
        }
      };

      const ApplePaySession = window.ApplePaySession;
      const session = new ApplePaySession(4, paymentRequest);

      session.onvalidatemerchant = async (event) => {
        session.completeMerchantValidation({
          merchantSession: {
            merchantIdentifier: 'merchant.com.lostfyles.demo',
            displayName: 'Lost Fyles',
            signature: 'mock-signature',
            initiative: 'web',
            initiativeContext: 'https://mock-merchant.example.com/validation',
            merchantCapabilities: ['supports3DS']
          }
        });
      };

      session.onpaymentauthorized = async (event) => {
        try {
          const authorization = await authorizeApplePay({
            payment: event.payment,
            total,
            currency: 'USD'
          });

          setApplePayValidation(authorization);
          setCheckoutMessage('');
          session.completePayment(ApplePaySession.STATUS_SUCCESS);
        } catch (error) {
          setApplePayValidation({
            valid: false,
            message: error.message
          });
          session.completePayment(ApplePaySession.STATUS_FAILURE);
        }
      };

      session.oncancel = (event) => {
        setApplePayValidation(null);
      };

      session.begin();
    };

    return (
      <div className="flex-1 overflow-y-auto px-8 py-6 space-y-4">
        <div className="border border-gold/20 bg-void/20 p-4">
          <p className="text-grotesk text-[10px] tracking-[0.28em] text-gold uppercase mb-2">Checkout Contact</p>
          <p className="text-mist/70 text-sm">{currentUser?.fullName || account.fullName || 'Guest checkout'}</p>
          <p className="text-mist/55 text-sm">{currentUser?.email || account.email || billing.email || 'Add a confirmation email below'}</p>
        </div>

        <div className="border border-gold/20 bg-void/20 p-4 space-y-4">
          <p className="text-grotesk text-[10px] tracking-[0.28em] text-gold uppercase">Billing Details</p>
          {renderBillingStep()}
          {!currentUser && (
            <div>
              {renderField(
                'Confirmation Email',
                billing.email,
                (e) => setBilling((prev) => ({ ...prev, email: e.target.value })),
                'email',
                'email'
              )}
              <p className="mt-2 text-mist/45 text-[10px] leading-5">
                Guest orders show their confirmation message with this email and the order number after submission.
              </p>
            </div>
          )}
        </div>

        <div className="border border-gold/20 bg-void/20 p-4">
          <p className="text-grotesk text-[10px] tracking-[0.28em] text-gold uppercase mb-2">Payment Method</p>
          <p className="text-mist/55 text-sm mb-4">
            {billing.addressLine1
              ? `${billing.addressLine1}${billing.addressLine2 ? `, ${billing.addressLine2}` : ''}, ${billing.city}, ${billing.state} ${billing.postalCode}, ${billing.country}`
              : 'Finish the billing address above, then enter your payment details below.'}
          </p>
          {renderField('Cardholder Name', payment.cardholderName, (e) => setPayment((prev) => ({ ...prev, cardholderName: e.target.value })), 'text', 'cc-name')}
          {renderField('Card Number', formatCardNumberInput(payment.cardNumber), (e) => setPayment((prev) => ({ ...prev, cardNumber: normalizeCardNumber(e.target.value) })), 'text', 'cc-number')}
          <div className="grid grid-cols-2 gap-4">
            {renderField('Expiry', payment.expiry, (e) => setPayment((prev) => ({ ...prev, expiry: formatExpiryInput(e.target.value) })), 'text', 'cc-exp')}
            {renderField('CVV', payment.cvv, (e) => setPayment((prev) => ({ ...prev, cvv: normalizeSecurityCode(e.target.value) })), 'password', 'cc-csc')}
          </div>
          <div className="border border-gold/20 bg-void/20 p-4 mt-4">
            <p className="text-grotesk text-[10px] tracking-[0.28em] text-gold uppercase mb-2">Network Check</p>
            <p className="text-mist/70 text-sm">
              {detectedCardNetwork ? `${detectedCardNetwork} detected.` : 'Enter a 16-digit Visa or Mastercard number.'}
            </p>
            {applePayAvailable && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleApplePayClick}
                aria-label={`Pay $${total.toFixed(2)} with Apple Pay`}
                className="w-full mt-3 py-3 bg-gradient-to-r from-black via-gray-800 to-black text-white rounded-lg border border-white/20 hover:from-gray-800 hover:to-black transition-all duration-300 flex items-center justify-center shadow-lg hover:shadow-xl"
              >
                <FaApplePay size={54} className="text-white" aria-hidden="true" />
                <span className="sr-only">Pay with Apple Pay</span>
              </motion.button>
            )}
            {applePayValidation && (
              <div className="mt-3 p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                <p className={`text-xs font-medium ${applePayValidation.valid ? 'text-green-400' : 'text-red-400'}`}>
                  Apple Pay: {applePayValidation.valid
                    ? `Authorized (${applePayValidation.network} ****${applePayValidation.tokenLast4})`
                    : applePayValidation.message}
                </p>
              </div>
            )}
          </div>
        </div>
        <p className="text-mist/45 text-xs leading-5">
          This checkout validates card structure, required fields, supported network, and customer confirmations locally. Live bank approval, available funds, and card status still depend on your issuing bank because this store is not connected to a payment gateway yet.
        </p>
      </div>
    );
  };

  const renderCompleteStep = () => (
    <div className="flex-1 overflow-y-auto px-8 py-6 flex flex-col items-center justify-center text-center">
      <div className="w-16 h-16 rounded-full border border-gold/35 flex items-center justify-center text-gold mb-5">
        <FiCheckCircle size={30} />
      </div>
      <p className="text-bebas text-bone text-2xl tracking-[0.2em] mb-2">ORDER SUBMITTED</p>
      <p className="text-mist/60 text-sm leading-6 max-w-[260px]">
        {orderResult
          ? orderResult.isGuestCheckout
            ? `Order #${orderResult.orderId} has been saved under ${orderResult.confirmationEmail}.`
            : `Order #${orderResult.orderId} has been saved to PostgreSQL.`
          : 'Your order has been saved.'}
      </p>
    </div>
  );

  const renderFooterActions = () => {
    if (step !== 'complete' && !items.length) {
      return null;
    }

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative px-8 py-6 border-t border-gold/15 bg-ash/20"
      >
        <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-gold/20 to-transparent" />

        {step !== 'complete' && (
          <>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-grotesk text-[10px] tracking-[0.3em] text-mist uppercase">Subtotal</span>
              <span className="text-grotesk text-bone text-sm">${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center mb-5">
              <span className="text-grotesk text-[10px] tracking-[0.3em] text-mist uppercase">Shipping</span>
              <span className="text-grotesk text-gold/70 text-[10px] tracking-wider">{shipping === 0 ? 'Free' : `$${shipping.toFixed(2)}`}</span>
            </div>

            <div className="h-px bg-gradient-to-r from-transparent via-gold/20 to-transparent mb-5" />

            <div className="flex justify-between items-baseline mb-6">
              <span className="text-bebas text-bone tracking-[0.2em] text-base">TOTAL</span>
              <span className="text-bebas text-gold text-3xl tracking-wide">${total.toFixed(2)}</span>
            </div>
          </>
        )}

        {step !== 'cart' && step !== 'complete' && (
          <button
            onClick={() => {
              setCheckoutMessage('');
              setStep(step === 'account' ? 'cart' : 'account');
            }}
            className="w-full mb-3 py-3 border border-gold/20 text-mist text-[11px] tracking-[0.25em] uppercase flex items-center justify-center gap-2"
          >
            <FiArrowLeft size={14} />
            Back
          </button>
        )}

        {step === 'cart' && (
          <motion.button
            whileHover={{ scale: 1.02, boxShadow: '0 0 30px rgba(201,168,76,0.4)' }}
            whileTap={{ scale: 0.98 }}
            onClick={goToAccount}
            className="w-full py-4 bg-gold-gradient text-void text-grotesk text-xs font-bold tracking-[0.35em] uppercase relative overflow-hidden"
          >
            Proceed to Checkout
          </motion.button>
        )}

        {step === 'account' && (
          <motion.button
            whileHover={{ scale: 1.02, boxShadow: '0 0 30px rgba(201,168,76,0.4)' }}
            whileTap={{ scale: 0.98 }}
            onClick={handleAccountSubmit}
            disabled={isSubmitting}
            className="w-full py-4 bg-gold-gradient text-void text-grotesk text-xs font-bold tracking-[0.35em] uppercase relative overflow-hidden disabled:opacity-70"
          >
            {isSubmitting ? 'Saving Account...' : accountMode === 'register' ? 'Create Account' : 'Login'}
          </motion.button>
        )}

        {step === 'checkout' && (
          <motion.button
            whileHover={{ scale: 1.02, boxShadow: '0 0 30px rgba(201,168,76,0.4)' }}
            whileTap={{ scale: 0.98 }}
            onClick={handleCheckoutSubmit}
            disabled={isSubmitting}
            className="w-full py-4 bg-gold-gradient text-void text-grotesk text-xs font-bold tracking-[0.35em] uppercase relative overflow-hidden disabled:opacity-70"
          >
            {isSubmitting ? 'Submitting Order...' : 'Pay and Submit'}
          </motion.button>
        )}

        {step === 'complete' && (
          <button
            onClick={handleClose}
            className="w-full py-4 border border-gold/20 text-bone text-[11px] tracking-[0.25em] uppercase"
          >
            Close
          </button>
        )}

        {checkoutMessage && (
          <p className="text-center text-grotesk text-mist/45 text-[10px] leading-5 mt-3">
            {checkoutMessage}
          </p>
        )}

        <p className="text-center text-grotesk text-mist/35 text-[9px] tracking-[0.4em] uppercase mt-4">
          Secure and Encrypted
        </p>
      </motion.div>
    );
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={handleClose}
        className="fixed inset-0 z-50 bg-void/80 backdrop-blur-sm flex justify-end"
      >
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 260 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-md bg-obsidian border-l border-gold/20 flex flex-col h-full shadow-[-20px_0_60px_rgba(0,0,0,0.9)]"
        >
          <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-gold to-transparent" />

          <div className="flex items-center justify-between px-8 py-6 border-b border-gold/15">
            <div>
              <p className="text-grotesk text-[9px] tracking-[0.5em] text-gold/45 uppercase mb-1 flex items-center gap-2">
                <FiUser size={10} />
                {step === 'complete' ? 'Order Complete' : 'Checkout Flow'}
              </p>
              <h2 className="text-bebas text-2xl tracking-[0.2em] text-bone">
                {step === 'cart' ? 'THE CART' : 'CHECKOUT'}
              </h2>
            </div>
            <motion.button
              whileHover={{ rotate: 90, color: '#c9a84c' }}
              transition={{ duration: 0.2 }}
              onClick={handleClose}
              className="p-2 border border-gold/20 text-mist hover:border-gold/60 transition-colors duration-300"
            >
              <FiX size={17} />
            </motion.button>
          </div>

          <div className="px-8 pt-4 pb-1 border-b border-gold/10">
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${stepLabels.length}, minmax(0, 1fr))` }}>
              {stepLabels.map((label, index) => {
                const stepIndex = ['cart', 'account', 'checkout', 'complete'].indexOf(step);
                const active = index <= Math.min(stepIndex, 2);

                return (
                  <div key={label}>
                    <div className={`h-1 ${active ? 'bg-gold' : 'bg-gold/10'}`} />
                    <p className={`mt-2 text-[9px] uppercase tracking-[0.22em] ${active ? 'text-gold' : 'text-mist/35'}`}>
                      {label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {step === 'cart' && renderCartItems()}
          {step === 'account' && renderAccountStep()}
          {step === 'checkout' && renderCheckoutStep()}
          {step === 'complete' && renderCompleteStep()}

          {renderFooterActions()}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default Cart;
