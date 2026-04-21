import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiArchive,
  FiArrowLeft,
  FiCheckCircle,
  FiChevronRight,
  FiClock,
  FiLock,
  FiLogOut,
  FiMail,
  FiShield,
  FiShoppingBag,
  FiUserCheck
} from 'react-icons/fi';
import '../styles/AdminPortal.css';
import { invalidEmailMessage, validateEmailAddress } from '../utils/emailValidation';

const defaultCredentials = {
  email: '',
  password: ''
};

const workspaceViews = [
  {
    id: 'received',
    label: 'Received',
    icon: FiClock,
    description: 'Fresh orders waiting to be worked.'
  },
  {
    id: 'processed',
    label: 'Processed',
    icon: FiCheckCircle,
    description: 'Orders currently being handled or ready to ship.'
  },
  {
    id: 'archived',
    label: 'Past Orders',
    icon: FiArchive,
    description: 'Completed work kept for reference.'
  }
];

const formatCurrency = (value, currency = 'USD') => new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency
}).format(Number(value || 0));

const formatOrderDate = (value) => {
  if (!value) {
    return 'Unknown date';
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(new Date(value));
};

const AdminPortal = ({
  adminUser,
  loginAdmin,
  logoutAdmin,
  fetchAdminOrders,
  updateAdminOrderStatus
}) => {
  const [credentials, setCredentials] = useState(defaultCredentials);
  const [status, setStatus] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orders, setOrders] = useState([]);
  const [contactEmail, setContactEmail] = useState('Lostfylestx@gmail.com');
  const [ordersStatus, setOrdersStatus] = useState('');
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [activeView, setActiveView] = useState('received');
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  useEffect(() => {
    if (!adminUser) {
      return;
    }

    const loadOrders = async () => {
      setIsLoadingOrders(true);
      setOrdersStatus('');

      try {
        const data = await fetchAdminOrders();
        const incomingOrders = Array.isArray(data.orders) ? data.orders : [];
        setOrders(incomingOrders);
        setContactEmail(data.contactEmail || 'Lostfylestx@gmail.com');
      } catch (error) {
        setOrdersStatus(error.message);
      } finally {
        setIsLoadingOrders(false);
      }
    };

    loadOrders();
  }, [adminUser, fetchAdminOrders]);

  const ordersByView = useMemo(() => {
    const grouped = {
      received: [],
      processed: [],
      archived: []
    };

    orders.forEach((order) => {
      const key = grouped[order.order_status] ? order.order_status : 'received';
      grouped[key].push(order);
    });

    return grouped;
  }, [orders]);

  const selectedOrders = useMemo(
    () => ordersByView[activeView] || [],
    [activeView, ordersByView]
  );

  useEffect(() => {
    if (!selectedOrders.length) {
      setSelectedOrderId(null);
      return;
    }

    const existingSelection = selectedOrders.find((order) => order.id === selectedOrderId);

    if (!existingSelection) {
      setSelectedOrderId(selectedOrders[0].id);
    }
  }, [selectedOrderId, selectedOrders]);

  const selectedOrder = useMemo(
    () => selectedOrders.find((order) => order.id === selectedOrderId) || null,
    [selectedOrderId, selectedOrders]
  );

  const adminFacts = useMemo(() => ([
    {
      label: 'Role',
      value: adminUser?.role || 'admin'
    },
    {
      label: 'Account',
      value: adminUser?.email || 'Locked'
    },
    {
      label: 'Workspace',
      value: adminUser ? workspaceViews.find((view) => view.id === activeView)?.label || 'Received' : 'Pending login'
    },
    {
      label: 'Orders',
      value: adminUser ? String(orders.length) : 'Locked'
    }
  ]), [activeView, adminUser, orders.length]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validateEmailAddress(credentials.email)) {
      setStatus(invalidEmailMessage);
      return;
    }

    setIsSubmitting(true);
    setStatus('');

    try {
      await loginAdmin(credentials);
      setStatus('Admin access granted.');
    } catch (error) {
      setStatus(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildBillingAddress = (order) => [
    order.billing_address_line1,
    order.billing_address_line2,
    `${order.billing_city}, ${order.billing_state} ${order.billing_postal_code}`.trim(),
    order.billing_country
  ].filter(Boolean).join(', ');

  const buildForwardEmail = (order) => {
    const itemLines = (order.items || []).map((item) => (
      `- ${item.name} x${item.quantity} at ${formatCurrency(item.price, order.currency)}`
    )).join('\n');

    const subject = `Order #${order.id} follow-up for ${order.customer_name}`;
    const body = [
      `Please review order #${order.id}.`,
      '',
      `Customer: ${order.customer_name}`,
      `Customer Email: ${order.customer_email}`,
      `Order Date: ${formatOrderDate(order.created_at)}`,
      `Workspace Status: ${order.order_status}`,
      `Payment Status: ${order.payment_status}`,
      `Card Last4: ${order.card_last4 || 'N/A'}`,
      `Billing Address: ${buildBillingAddress(order) || 'N/A'}`,
      '',
      'Items:',
      itemLines || '- No items captured',
      '',
      `Subtotal: ${formatCurrency(order.subtotal, order.currency)}`,
      `Shipping: ${formatCurrency(order.shipping, order.currency)}`,
      `Total: ${formatCurrency(order.total, order.currency)}`
    ].join('\n');

    return `mailto:${contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const handleMoveOrder = async (orderStatus) => {
    if (!selectedOrder) {
      return;
    }

    setIsUpdatingStatus(true);
    setOrdersStatus('');

    try {
      await updateAdminOrderStatus(selectedOrder.id, orderStatus);
      setOrders((currentOrders) => currentOrders.map((order) => (
        order.id === selectedOrder.id ? { ...order, order_status: orderStatus } : order
      )));
      setActiveView(orderStatus);
    } catch (error) {
      setOrdersStatus(error.message);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  return (
    <div className="admin-portal">
      <div className="admin-portal__backdrop" />
      <div className="admin-portal__inner">
        <div className="admin-portal__topbar">
          <Link className="admin-portal__back" to="/">
            <FiArrowLeft />
            Back to Store
          </Link>
          {adminUser && (
            <button className="admin-portal__logout" onClick={logoutAdmin}>
              <FiLogOut />
              Logout
            </button>
          )}
        </div>

        <section className="admin-portal__hero">
          <p className="admin-portal__eyebrow">Restricted Access</p>
          <h1>Lost Fyles Admin</h1>
          <p className="admin-portal__lede">
            A multi-view workspace for receiving, processing, and archiving orders with a clickable review flow.
          </p>
        </section>

        <section className="admin-portal__grid">
          <article className="admin-card admin-card--login">
            {!adminUser ? (
              <>
                <div className="admin-card__title">
                  <FiLock />
                  <span>Admin Login</span>
                </div>
                <form className="admin-form" onSubmit={handleSubmit}>
                  <label>
                    <span>Email</span>
                    <input
                      type="email"
                      value={credentials.email}
                      onChange={(event) => setCredentials((current) => ({ ...current, email: event.target.value }))}
                      autoComplete="username"
                    />
                  </label>
                  <label>
                    <span>Password</span>
                    <input
                      type="password"
                      value={credentials.password}
                      onChange={(event) => setCredentials((current) => ({ ...current, password: event.target.value }))}
                      autoComplete="current-password"
                    />
                  </label>
                  <button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Signing In...' : 'Sign In as Admin'}
                  </button>
                </form>
                {status && <p className="admin-card__status">{status}</p>}
              </>
            ) : (
              <>
                <div className="admin-card__title">
                  <FiUserCheck />
                  <span>Admin Session Active</span>
                </div>
                <p className="admin-card__welcome">
                  Signed in as <strong>{adminUser.fullName}</strong>.
                </p>
                <p className="admin-card__hint">
                  Open a lane, click an order row, review the details, then mark it processed or archive it once the real work is done.
                </p>
                {status && <p className="admin-card__status">{status}</p>}
              </>
            )}
          </article>

          <article className="admin-card">
            <div className="admin-card__title">
              <FiShield />
              <span>Access Snapshot</span>
            </div>
            <div className="admin-stats">
              {adminFacts.map((fact) => (
                <div className="admin-stat" key={fact.label}>
                  <span>{fact.label}</span>
                  <strong>{fact.value}</strong>
                </div>
              ))}
            </div>
          </article>
        </section>

        {adminUser && (
          <section className="admin-workspace">
            <div className="admin-orders__header">
              <div>
                <p className="admin-portal__eyebrow">Order Workspace</p>
                <h2>Operations Board</h2>
              </div>
              <p className="admin-orders__contact">
                Forward destination: <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
              </p>
            </div>

            <div className="admin-view-tabs">
              {workspaceViews.map((view) => {
                const Icon = view.icon;
                const count = ordersByView[view.id]?.length || 0;

                return (
                  <button
                    key={view.id}
                    type="button"
                    className={`admin-view-tab ${activeView === view.id ? 'is-active' : ''}`}
                    onClick={() => setActiveView(view.id)}
                  >
                    <span className="admin-view-tab__top">
                      <Icon />
                      {view.label}
                    </span>
                    <strong>{count}</strong>
                    <small>{view.description}</small>
                  </button>
                );
              })}
            </div>

            {ordersStatus && <p className="admin-card__status">{ordersStatus}</p>}

            {isLoadingOrders ? (
              <div className="admin-workspace__empty">
                <p className="admin-card__hint">Loading saved orders...</p>
              </div>
            ) : (
              <div className="admin-workspace__grid">
                <div className="admin-order-rail">
                  <div className="admin-order-rail__header">
                    <h3>{workspaceViews.find((view) => view.id === activeView)?.label}</h3>
                    <span>{selectedOrders.length} orders</span>
                  </div>

                  {!selectedOrders.length ? (
                    <div className="admin-workspace__empty">
                      <p className="admin-card__hint">No orders in this lane right now.</p>
                    </div>
                  ) : (
                    <div className="admin-order-rows">
                      {selectedOrders.map((order) => (
                        <button
                          key={order.id}
                          type="button"
                          className={`admin-order-row ${selectedOrder?.id === order.id ? 'is-selected' : ''}`}
                          onClick={() => setSelectedOrderId(order.id)}
                        >
                          <div>
                            <p className="admin-order-card__label">Order #{order.id}</p>
                            <h4>{order.customer_name}</h4>
                            <p className="admin-order-card__meta">{order.customer_email}</p>
                            <p className="admin-order-card__meta">{formatOrderDate(order.created_at)}</p>
                          </div>
                          <div className="admin-order-row__side">
                            <strong>{formatCurrency(order.total, order.currency)}</strong>
                            <span>{order.payment_status}</span>
                            <FiChevronRight />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="admin-order-detail">
                  {selectedOrder ? (
                    <>
                      <div className="admin-order-detail__top">
                        <div>
                          <p className="admin-order-card__label">Order Detail</p>
                          <h3>#{selectedOrder.id} for {selectedOrder.customer_name}</h3>
                          <p className="admin-order-card__meta">{selectedOrder.customer_email}</p>
                        </div>
                        <div className="admin-order-card__summary">
                          <span>{formatCurrency(selectedOrder.total, selectedOrder.currency)}</span>
                          <small>{selectedOrder.order_status}</small>
                        </div>
                      </div>

                      <div className="admin-order-detail__actions">
                        <button
                          type="button"
                          onClick={() => handleMoveOrder('received')}
                          disabled={isUpdatingStatus || selectedOrder.order_status === 'received'}
                        >
                          Mark Received
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveOrder('processed')}
                          disabled={isUpdatingStatus || selectedOrder.order_status === 'processed'}
                        >
                          Mark Processed
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveOrder('archived')}
                          disabled={isUpdatingStatus || selectedOrder.order_status === 'archived'}
                        >
                          Archive
                        </button>
                      </div>

                      <div className="admin-order-detail__sections">
                        <div className="admin-order-card__info">
                          <span>Customer</span>
                          <strong>{selectedOrder.customer_name}</strong>
                          <small>{selectedOrder.customer_email}</small>
                        </div>
                        <div className="admin-order-card__info">
                          <span>Billing</span>
                          <strong>{buildBillingAddress(selectedOrder) || 'N/A'}</strong>
                        </div>
                        <div className="admin-order-card__info">
                          <span>Payment</span>
                          <strong>{selectedOrder.payment_method} {selectedOrder.card_last4 ? `ending in ${selectedOrder.card_last4}` : ''}</strong>
                          <small>{selectedOrder.payment_status}</small>
                        </div>
                        <div className="admin-order-card__info">
                          <span>Placed</span>
                          <strong>{formatOrderDate(selectedOrder.created_at)}</strong>
                        </div>
                      </div>

                      <div className="admin-order-card__items">
                        <p className="admin-order-card__label">
                          <FiShoppingBag />
                          Items in Order
                        </p>
                        {(selectedOrder.items || []).map((item) => (
                          <div className="admin-order-item" key={`${selectedOrder.id}-${item.id}-${item.name}`}>
                            <span>{item.name} x{item.quantity}</span>
                            <strong>{formatCurrency(item.price, selectedOrder.currency)}</strong>
                          </div>
                        ))}
                      </div>

                      <div className="admin-order-detail__totals">
                        <div className="admin-order-item">
                          <span>Subtotal</span>
                          <strong>{formatCurrency(selectedOrder.subtotal, selectedOrder.currency)}</strong>
                        </div>
                        <div className="admin-order-item">
                          <span>Shipping</span>
                          <strong>{formatCurrency(selectedOrder.shipping, selectedOrder.currency)}</strong>
                        </div>
                        <div className="admin-order-item">
                          <span>Total</span>
                          <strong>{formatCurrency(selectedOrder.total, selectedOrder.currency)}</strong>
                        </div>
                      </div>

                      <div className="admin-order-card__actions">
                        <a className="admin-order-card__mail" href={`mailto:${selectedOrder.customer_email}`}>
                          <FiMail />
                          Email Customer
                        </a>
                        <a className="admin-order-card__mail admin-order-card__mail--accent" href={buildForwardEmail(selectedOrder)}>
                          <FiMail />
                          Forward to Contact
                        </a>
                      </div>
                    </>
                  ) : (
                    <div className="admin-workspace__empty">
                      <p className="admin-card__hint">Choose an order row to inspect the full details.</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default AdminPortal;
