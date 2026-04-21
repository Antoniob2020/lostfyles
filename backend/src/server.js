const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { Pool } = require('pg');
const { createApplePayProcessor } = require('./applePayProcessor');

const isPackaged = Boolean(process.pkg);
const runtimeRootDir = isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..');
const frontendBuildDir = isPackaged
  ? path.join(runtimeRootDir, 'build')
  : path.join(__dirname, '..', '..', 'build');
const initSqlPath = path.join(runtimeRootDir, 'db', 'init.sql');
const initSql = fs.existsSync(initSqlPath) ? fs.readFileSync(initSqlPath, 'utf8') : '';

dotenv.config({ path: path.join(runtimeRootDir, '.env') });

const app = express();
const port = Number(process.env.PORT || 4000);
const adminSessionSecret = process.env.ADMIN_SESSION_SECRET || 'lost-fyles-admin-session-secret';
const dataDir = path.join(runtimeRootDir, 'data');
const localStorePath = path.join(dataDir, 'local-store.json');
const postalLookupCache = new Map();

const adminConfig = {
  fullName: process.env.ADMIN_FULL_NAME || 'Lost Fyles Admin',
  email: process.env.ADMIN_EMAIL || 'admin@lostfyles.com',
  password: process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!'
};
const contactEmail = process.env.CONTACT_EMAIL || 'Lostfylestx@gmail.com';
const invalidEmailMessage = 'Invalid email address. Enter a valid username and domain.';
const invalidCardholderNameMessage = 'Enter the cardholder name exactly as it appears on the card.';
const invalidCardNumberMessage = 'Enter a valid 16-digit Visa or Mastercard card number.';
const invalidExpiryMessage = 'Enter a valid future expiration date in MM/YY format.';
const invalidCvvMessage = 'Enter the 3-digit security code from the back of the card.';
const activeFundsConfirmationMessage = 'Confirm the card is linked to an active account with enough available funds.';
const onlineTransactionsConfirmationMessage = 'Confirm online or card-not-present transactions are enabled for this card.';
const cardUnlockConfirmationMessage = 'Confirm the card is unlocked and available for real-time bank approval.';
const applePayProcessor = createApplePayProcessor();
const shouldServeFrontend = isPackaged || process.env.SERVE_FRONTEND === 'true';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  host: process.env.PGHOST,
  port: process.env.PGPORT ? Number(process.env.PGPORT) : undefined,
  database: process.env.PGDATABASE,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD
});

app.use(cors());
app.use(express.json());

const hashPassword = (password) =>
  crypto.createHash('sha256').update(password).digest('hex');

const normalizeEmail = (email) => (
  typeof email === 'string' ? email.trim().toLowerCase() : ''
);

const localPartPattern = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const domainLabelPattern = /^[A-Za-z0-9-]+$/;

const validateEmailAddress = (email) => {
  const normalizedEmail = typeof email === 'string' ? email.trim() : '';

  if (!normalizedEmail || normalizedEmail.length > 254) {
    return false;
  }

  const emailParts = normalizedEmail.split('@');

  if (emailParts.length !== 2) {
    return false;
  }

  const [localPart, domain] = emailParts;

  if (!localPart || !domain || localPart.length > 64) {
    return false;
  }

  if (
    !localPartPattern.test(localPart) ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..')
  ) {
    return false;
  }

  const domainLabels = domain.split('.');

  if (domainLabels.length < 2) {
    return false;
  }

  if (domainLabels.some((label) => (
    !label ||
    label.length > 63 ||
    label.startsWith('-') ||
    label.endsWith('-') ||
    !domainLabelPattern.test(label)
  ))) {
    return false;
  }

  const topLevelDomain = domainLabels[domainLabels.length - 1];

  return topLevelDomain.length >= 2 && /[A-Za-z]/.test(topLevelDomain);
};

const normalizeUsPostalCode = (value) => String(value || '').replace(/\D/g, '').slice(0, 5);

const lookupUsPostalCode = async (postalCode) => {
  const normalizedPostalCode = normalizeUsPostalCode(postalCode);

  if (normalizedPostalCode.length !== 5) {
    return null;
  }

  const cachedLocation = postalLookupCache.get(normalizedPostalCode);

  if (cachedLocation) {
    return cachedLocation;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(`https://api.zippopotam.us/us/${normalizedPostalCode}`, {
      headers: {
        Accept: 'application/json'
      },
      signal: controller.signal
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Postal lookup failed with status ${response.status}.`);
    }

    const result = await response.json();
    const primaryPlace = Array.isArray(result.places) ? result.places[0] : null;

    if (!primaryPlace) {
      throw new Error('Postal lookup returned no location data.');
    }

    const location = {
      postalCode: normalizedPostalCode,
      city: primaryPlace['place name'],
      state: primaryPlace.state,
      stateCode: primaryPlace['state abbreviation'],
      country: result.country
    };

    postalLookupCache.set(normalizedPostalCode, location);
    return location;
  } finally {
    clearTimeout(timeoutId);
  }
};

const normalizeCardNumber = (value) => String(value || '').replace(/\D/g, '').slice(0, 16);

const detectCardNetwork = (value) => {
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

const validateCardholderName = (value) => {
  const normalizedName = String(value || '').trim();

  if (!/^[A-Za-z][A-Za-z .'-]{1,78}$/.test(normalizedName)) {
    return false;
  }

  return (normalizedName.match(/[A-Za-z]/g) || []).length >= 2;
};

const normalizeExpiry = (value) => {
  const match = String(value || '').trim().match(/^(\d{2})\s*\/\s*(\d{2}|\d{4})$/);

  if (!match) {
    return '';
  }

  const month = Number(match[1]);
  const year = Number(match[2].length === 2 ? `20${match[2]}` : match[2]);

  if (month < 1 || month > 12) {
    return '';
  }

  const expiryCutoff = new Date(year, month, 0, 23, 59, 59, 999);

  if (Number.isNaN(expiryCutoff.getTime()) || expiryCutoff < new Date()) {
    return '';
  }

  return `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`;
};

const normalizeSecurityCode = (value) => String(value || '').replace(/\D/g, '').slice(0, 3);

const validateCardPaymentVerification = (verification) => {
  if (!verification || typeof verification !== 'object') {
    return { valid: false, message: 'Complete the required card verification fields before submitting.' };
  }

  if (!validateCardholderName(verification.cardholderName)) {
    return { valid: false, message: invalidCardholderNameMessage };
  }

  const cardNumber = normalizeCardNumber(verification.cardNumber);
  const network = detectCardNetwork(cardNumber);

  if (!network || !passesLuhnCheck(cardNumber)) {
    return { valid: false, message: invalidCardNumberMessage };
  }

  const expiry = normalizeExpiry(verification.expiry);

  if (!expiry) {
    return { valid: false, message: invalidExpiryMessage };
  }

  if (!/^\d{3}$/.test(normalizeSecurityCode(verification.cvv))) {
    return { valid: false, message: invalidCvvMessage };
  }

  if (verification.activeFundsConfirmed !== true) {
    return { valid: false, message: activeFundsConfirmationMessage };
  }

  if (verification.onlineTransactionsConfirmed !== true) {
    return { valid: false, message: onlineTransactionsConfirmationMessage };
  }

  if (verification.cardUnlockedConfirmed !== true) {
    return { valid: false, message: cardUnlockConfirmationMessage };
  }

  return {
    valid: true,
    network,
    expiry,
    cardholderName: String(verification.cardholderName || '').trim(),
    last4: cardNumber.slice(-4),
    verificationChecklist: {
      activeFundsConfirmed: true,
      onlineTransactionsConfirmed: true,
      cardUnlockedConfirmed: true
    }
  };
};

const validatePaymentVerification = async (verification, orderSummary = {}) => {
  if (verification?.applePay) {
    return applePayProcessor.consumeAuthorization({
      authorizationId: verification.applePay.authorizationId,
      total: orderSummary.total,
      currency: orderSummary.currency
    });
  }

  return validateCardPaymentVerification(verification);
};

const createAdminToken = (user) => {
  const payload = `${user.id}:${user.email}:${adminSessionSecret}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
};

const extractBearerToken = (req) => {
  const header = req.headers.authorization || '';

  if (!header.startsWith('Bearer ')) {
    return '';
  }

  return header.slice('Bearer '.length).trim();
};

const sanitizeUser = (user) => ({
  id: user.id,
  fullName: user.full_name,
  email: user.email,
  role: user.role,
  createdAt: user.created_at
});

const duplicateError = (message) => {
  const error = new Error(message);
  error.code = '23505';
  return error;
};

const sortOrdersDescending = (orders) => (
  [...orders].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
);

const createFileStore = () => {
  const ensureLocalFile = () => {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    if (!fs.existsSync(localStorePath)) {
      fs.writeFileSync(localStorePath, JSON.stringify({
        nextUserId: 1,
        nextOrderId: 1,
        nextOrderItemId: 1,
        users: [],
        orders: [],
        orderItems: []
      }, null, 2));
    }
  };

  const readState = () => {
    ensureLocalFile();
    return JSON.parse(fs.readFileSync(localStorePath, 'utf8'));
  };

  const writeState = (state) => {
    fs.writeFileSync(localStorePath, JSON.stringify(state, null, 2));
  };

  const buildOrderRows = (state) => {
    return sortOrdersDescending(state.orders).map((order) => ({
      ...order,
      items: state.orderItems
        .filter((item) => item.order_id === order.id)
        .map((item) => ({
          id: item.product_id,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          image: item.image
        }))
    }));
  };

  return {
    mode: 'file',
    initialize: async () => {
      ensureLocalFile();
    },
    healthCheck: async () => ({
      ok: true,
      database: 'local-file',
      time: new Date().toISOString()
    }),
    ensureAdminAccount: async (config) => {
      const state = readState();
      const email = normalizeEmail(config.email);
      const existingIndex = state.users.findIndex((user) => user.email === email);
      const adminUser = {
        id: existingIndex >= 0 ? state.users[existingIndex].id : state.nextUserId,
        full_name: config.fullName.trim(),
        email,
        role: 'admin',
        password_hash: hashPassword(config.password),
        created_at: existingIndex >= 0 ? state.users[existingIndex].created_at : new Date().toISOString()
      };

      if (existingIndex >= 0) {
        state.users[existingIndex] = adminUser;
      } else {
        state.users.push(adminUser);
        state.nextUserId += 1;
      }

      writeState(state);
    },
    registerUser: async (fullName, email, password) => {
      const state = readState();
      const normalizedEmail = normalizeEmail(email);

      if (state.users.some((user) => user.email === normalizedEmail)) {
        throw duplicateError('An account with that email already exists.');
      }

      const user = {
        id: state.nextUserId,
        full_name: fullName.trim(),
        email: normalizedEmail,
        role: 'customer',
        password_hash: hashPassword(password),
        created_at: new Date().toISOString()
      };

      state.users.push(user);
      state.nextUserId += 1;
      writeState(state);
      return user;
    },
    findUserByEmail: async (email) => {
      const state = readState();
      const normalizedEmail = normalizeEmail(email);
      return state.users.find((user) => user.email === normalizedEmail) || null;
    },
    findAdminByToken: async (token) => {
      const state = readState();
      return state.users.find((user) => user.role === 'admin' && createAdminToken(user) === token) || null;
    },
    listAdminOrders: async () => {
      const state = readState();
      return buildOrderRows(state);
    },
    updateOrderStatus: async (id, orderStatus) => {
      const state = readState();
      const orderId = Number(id);
      const order = state.orders.find((entry) => entry.id === orderId);

      if (!order) {
        return null;
      }

      order.order_status = orderStatus;
      writeState(state);
      return {
        id: order.id,
        order_status: order.order_status
      };
    },
    createOrder: async ({
      userId,
      customerName,
      customerEmail,
      billing,
      items,
      subtotal,
      shipping,
      total,
      currency,
      paymentMethod,
      paymentStatus,
      paymentResponse,
      cardLast4
    }) => {
      const state = readState();
      const createdAt = new Date().toISOString();
      const orderId = state.nextOrderId;
      const order = {
        id: orderId,
        user_id: userId || null,
        customer_name: customerName,
        customer_email: customerEmail,
        billing_address_line1: billing.addressLine1,
        billing_address_line2: billing.addressLine2 || null,
        billing_city: billing.city,
        billing_state: billing.state,
        billing_postal_code: billing.postalCode,
        billing_country: billing.country,
        payment_method: paymentMethod || 'card',
        payment_status: paymentStatus || 'submitted',
        order_status: 'received',
        card_last4: cardLast4 || null,
        subtotal,
        shipping,
        total,
        currency,
        raw_payment_response: paymentResponse || null,
        created_at: createdAt
      };

      state.orders.push(order);
      state.nextOrderId += 1;

      items.forEach((item) => {
        state.orderItems.push({
          id: state.nextOrderItemId,
          order_id: orderId,
          product_id: String(item.id),
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          image: item.image || null
        });
        state.nextOrderItemId += 1;
      });

      writeState(state);
      return {
        orderId,
        createdAt
      };
    }
  };
};

const createPostgresStore = () => ({
  mode: 'postgres',
  initialize: async () => {
    if (initSql) {
      await pool.query(initSql);
    }
  },
  healthCheck: async () => {
    const result = await pool.query('SELECT NOW() AS now');
    return {
      ok: true,
      database: 'connected',
      time: result.rows[0].now
    };
  },
  ensureAdminAccount: async (config) => {
    await pool.query(
      `INSERT INTO users (full_name, email, role, password_hash)
       VALUES ($1, $2, 'admin', $3)
       ON CONFLICT (email)
       DO UPDATE SET
         full_name = EXCLUDED.full_name,
         role = 'admin',
         password_hash = EXCLUDED.password_hash`,
      [
        config.fullName.trim(),
        normalizeEmail(config.email),
        hashPassword(config.password)
      ]
    );
  },
  registerUser: async (fullName, email, password) => {
    const result = await pool.query(
      `INSERT INTO users (full_name, email, role, password_hash)
       VALUES ($1, $2, 'customer', $3)
       RETURNING id, full_name, email, role, password_hash, created_at`,
      [fullName.trim(), normalizeEmail(email), hashPassword(password)]
    );
    return result.rows[0];
  },
  findUserByEmail: async (email) => {
    const result = await pool.query(
      `SELECT id, full_name, email, role, password_hash, created_at
       FROM users
       WHERE email = $1`,
      [normalizeEmail(email)]
    );
    return result.rows[0] || null;
  },
  findAdminByToken: async (token) => {
    const result = await pool.query(
      `SELECT id, full_name, email, role, created_at
       FROM users
       WHERE role = 'admin'`
    );
    return result.rows.find((user) => createAdminToken(user) === token) || null;
  },
  listAdminOrders: async () => {
    const result = await pool.query(
      `SELECT
        o.id,
        o.customer_name,
        o.customer_email,
        o.billing_address_line1,
        o.billing_address_line2,
        o.billing_city,
        o.billing_state,
        o.billing_postal_code,
        o.billing_country,
        o.payment_method,
        o.payment_status,
        o.order_status,
        o.card_last4,
        o.subtotal,
        o.shipping,
        o.total,
        o.currency,
        o.created_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', oi.product_id,
              'name', oi.name,
              'price', oi.price,
              'quantity', oi.quantity,
              'image', oi.image
            )
          ) FILTER (WHERE oi.id IS NOT NULL),
          '[]'::json
        ) AS items
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id
      GROUP BY o.id
      ORDER BY o.created_at DESC`
    );
    return result.rows;
  },
  updateOrderStatus: async (id, orderStatus) => {
    const result = await pool.query(
      `UPDATE orders
       SET order_status = $1
       WHERE id = $2
       RETURNING id, order_status`,
      [orderStatus, id]
    );
    return result.rows[0] || null;
  },
  createOrder: async ({
    userId,
    customerName,
    customerEmail,
    billing,
    items,
    subtotal,
    shipping,
    total,
    currency,
    paymentMethod,
    paymentStatus,
    paymentResponse,
    cardLast4
  }) => {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const orderResult = await client.query(
        `INSERT INTO orders (
          user_id,
          customer_name,
          customer_email,
          billing_address_line1,
          billing_address_line2,
          billing_city,
          billing_state,
          billing_postal_code,
          billing_country,
          payment_method,
          payment_status,
          order_status,
          card_last4,
          subtotal,
          shipping,
          total,
          currency,
          raw_payment_response
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'received', $12, $13, $14, $15, $16, $17)
        RETURNING id, created_at`,
        [
          userId || null,
          customerName,
          customerEmail,
          billing.addressLine1,
          billing.addressLine2 || null,
          billing.city,
          billing.state,
          billing.postalCode,
          billing.country,
          paymentMethod || 'card',
          paymentStatus || 'submitted',
          cardLast4 || null,
          subtotal,
          shipping,
          total,
          currency,
          paymentResponse || null
        ]
      );

      const order = orderResult.rows[0];

      for (const item of items) {
        await client.query(
          `INSERT INTO order_items (
            order_id,
            product_id,
            name,
            price,
            quantity,
            image
          )
          VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            order.id,
            String(item.id),
            item.name,
            item.price,
            item.quantity,
            item.image || null
          ]
        );
      }

      await client.query('COMMIT');

      return {
        orderId: order.id,
        createdAt: order.created_at
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
});

let store = null;

const initializeStore = async () => {
  const postgresStore = createPostgresStore();

  try {
    await postgresStore.initialize();
    await postgresStore.ensureAdminAccount(adminConfig);
    console.log('Using PostgreSQL storage.');
    return postgresStore;
  } catch (error) {
    console.warn(`PostgreSQL unavailable (${error.code || 'UNKNOWN'}). Falling back to local file storage.`);
    const fileStore = createFileStore();
    await fileStore.initialize();
    await fileStore.ensureAdminAccount(adminConfig);
    return fileStore;
  }
};

const requireAdminAuth = async (req, res, next) => {
  const token = extractBearerToken(req);

  if (!token) {
    return res.status(401).json({ error: 'Admin authorization is required.' });
  }

  try {
    const matchingAdmin = await store.findAdminByToken(token);

    if (!matchingAdmin) {
      return res.status(401).json({ error: 'Admin session is invalid or expired.' });
    }

    req.adminUser = sanitizeUser(matchingAdmin);
    next();
  } catch (error) {
    res.status(500).json({ error: 'Failed to validate admin session.', details: error.message });
  }
};

app.get('/api/health', async (_req, res) => {
  try {
    const health = await store.healthCheck();
    res.json({
      ...health,
      storageMode: store.mode
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message, storageMode: store?.mode || 'unknown' });
  }
});

app.get('/api/postal-lookup/:postalCode', async (req, res) => {
  const postalCode = normalizeUsPostalCode(req.params.postalCode);

  if (postalCode.length !== 5) {
    return res.status(400).json({ error: 'Enter a valid 5-digit U.S. ZIP code.' });
  }

  try {
    const location = await lookupUsPostalCode(postalCode);

    if (!location) {
      return res.status(404).json({ error: 'We could not find a city and state for that ZIP code.' });
    }

    res.json(location);
  } catch (error) {
    const statusCode = error.name === 'AbortError' ? 504 : 502;

    res.status(statusCode).json({
      error: 'Unable to look up that ZIP code right now.',
      details: error.message
    });
  }
});

app.post('/api/payments/apple-pay/authorize', async (req, res) => {
  const {
    payment,
    total,
    currency = 'USD'
  } = req.body || {};

  const authorization = applePayProcessor.authorize({
    payment,
    total,
    currency
  });

  if (!authorization.valid) {
    return res.status(400).json({ error: authorization.message });
  }

  res.status(201).json(authorization);
});

app.post('/api/auth/register', async (req, res) => {
  const { fullName, email, password } = req.body;

  if (!fullName || !email || !password) {
    return res.status(400).json({ error: 'Full name, email, and password are required.' });
  }

  if (!validateEmailAddress(email)) {
    return res.status(400).json({ error: invalidEmailMessage });
  }

  try {
    const user = await store.registerUser(fullName, email, password);
    res.status(201).json({ user: sanitizeUser(user) });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    res.status(500).json({ error: 'Failed to register account.', details: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  if (!validateEmailAddress(email)) {
    return res.status(400).json({ error: invalidEmailMessage });
  }

  try {
    const user = await store.findUserByEmail(email);

    if (!user || user.password_hash !== hashPassword(password)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    res.json({ user: sanitizeUser(user) });
  } catch (error) {
    res.status(500).json({ error: 'Failed to log in.', details: error.message });
  }
});

app.post('/api/auth/admin/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  if (!validateEmailAddress(email)) {
    return res.status(400).json({ error: invalidEmailMessage });
  }

  try {
    const user = await store.findUserByEmail(email);

    if (!user || user.password_hash !== hashPassword(password) || user.role !== 'admin') {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    res.json({
      user: sanitizeUser(user),
      token: createAdminToken(user)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to log in as admin.', details: error.message });
  }
});

app.get('/api/admin/orders', requireAdminAuth, async (_req, res) => {
  try {
    const orders = await store.listAdminOrders();
    res.json({
      contactEmail,
      orders
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load admin orders.', details: error.message });
  }
});

app.patch('/api/admin/orders/:id/status', requireAdminAuth, async (req, res) => {
  const { id } = req.params;
  const { orderStatus } = req.body;
  const allowedStatuses = new Set(['received', 'processed', 'archived']);

  if (!allowedStatuses.has(orderStatus)) {
    return res.status(400).json({ error: 'Invalid order status.' });
  }

  try {
    const order = await store.updateOrderStatus(id, orderStatus);

    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    res.json({
      message: 'Order status updated.',
      order
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update order status.', details: error.message });
  }
});

app.post('/api/orders', async (req, res) => {
  const {
    userId,
    customerName,
    customerEmail,
    billing,
    items,
    subtotal,
    shipping = 0,
    total,
    currency = 'USD',
    paymentVerification
  } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'At least one order item is required.' });
  }

  if (typeof subtotal !== 'number' || typeof total !== 'number') {
    return res.status(400).json({ error: 'Subtotal and total must be numbers.' });
  }

  if (items.some((item) => !item?.name || typeof item.price !== 'number' || !Number.isInteger(item.quantity) || item.quantity <= 0)) {
    return res.status(400).json({ error: 'Each order item must include a name, numeric price, and positive quantity.' });
  }

  if (!customerName || !customerEmail) {
    return res.status(400).json({ error: 'Customer name and email are required.' });
  }

  if (!validateEmailAddress(customerEmail)) {
    return res.status(400).json({ error: invalidEmailMessage });
  }

  if (!billing?.addressLine1 || !billing?.city || !billing?.state || !billing?.postalCode || !billing?.country) {
    return res.status(400).json({ error: 'Complete billing details are required.' });
  }

  const normalizedSubtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const normalizedShipping = typeof shipping === 'number' ? shipping : 0;
  const normalizedTotal = normalizedSubtotal + normalizedShipping;

  if (Math.abs(normalizedSubtotal - subtotal) > 0.01 || Math.abs(normalizedTotal - total) > 0.01) {
    return res.status(400).json({ error: 'Order totals do not match the submitted items.' });
  }

  const paymentValidation = await validatePaymentVerification(paymentVerification, {
    total: normalizedTotal,
    currency
  });

  if (!paymentValidation.valid) {
    return res.status(400).json({ error: paymentValidation.message });
  }

  try {
    const savedOrder = await store.createOrder({
      userId,
      customerName,
      customerEmail,
      billing,
      items,
      subtotal: normalizedSubtotal,
      shipping: normalizedShipping,
      total: normalizedTotal,
      currency,
      paymentMethod: paymentValidation.paymentMethod || paymentValidation.network,
      paymentStatus: paymentValidation.paymentStatus || 'verification-pending-bank-approval',
      paymentResponse: paymentValidation.paymentResponse || {
        cardholderName: paymentValidation.cardholderName,
        expiry: paymentValidation.expiry,
        network: paymentValidation.network,
        verificationChecklist: paymentValidation.verificationChecklist,
        bankApprovalStatus: 'pending_live_authorization'
      },
      cardLast4: paymentValidation.last4
    });

    res.status(201).json({
      message: 'Order stored successfully.',
      orderId: savedOrder.orderId,
      createdAt: savedOrder.createdAt,
      storageMode: store.mode
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to store order.', details: error.message });
  }
});

if (shouldServeFrontend && fs.existsSync(frontendBuildDir)) {
  app.use(express.static(frontendBuildDir));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }

    res.sendFile(path.join(frontendBuildDir, 'index.html'));
  });
}

initializeStore()
  .then((initializedStore) => {
    store = initializedStore;
    app.listen(port, () => {
      console.log(`LOST-FYLES backend listening on port ${port} using ${store.mode} storage`);
    });
  })
  .catch((error) => {
    console.error('Failed to initialize backend storage:', error);
    process.exit(1);
  });
