import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import Header from './components/Header';
import Hero from './components/Hero';
import Products from './components/Products';
import Cart from './components/Cart';
import Insight from './components/Insight';
import Footer from './components/Footer';
import AdminPortal from './components/AdminPortal';
import './styles/App.css';

const ADMIN_SESSION_KEY = 'lost-fyles-admin-session';

const Storefront = ({
  cartItems,
  showCart,
  setShowCart,
  addToCart,
  updateQuantity,
  removeFromCart,
  clearCart,
  registerAccount,
  loginAccount,
  authorizeApplePay,
  submitOrder,
  adminUser
}) => {
  const navigate = useNavigate();

  return (
    <div className="App">
      <Header
        cartCount={cartItems.reduce((sum, item) => sum + item.quantity, 0)}
        onCartClick={() => setShowCart(true)}
        onAdminClick={() => navigate('/admin')}
        adminLoggedIn={Boolean(adminUser)}
      />
      <Hero />
      <Products addToCart={addToCart} />
      <Insight />
      <Footer />
      {showCart && (
        <Cart
          items={cartItems}
          onClose={() => setShowCart(false)}
          updateQuantity={updateQuantity}
          removeFromCart={removeFromCart}
          clearCart={clearCart}
          registerAccount={registerAccount}
          loginAccount={loginAccount}
          authorizeApplePay={authorizeApplePay}
          submitOrder={submitOrder}
        />
      )}
    </div>
  );
};

function App() {
  const [cartItems, setCartItems] = useState([]);
  const [showCart, setShowCart] = useState(false);
  const [adminSession, setAdminSession] = useState(() => {
    try {
      const savedSession = window.localStorage.getItem(ADMIN_SESSION_KEY);
      return savedSession ? JSON.parse(savedSession) : null;
    } catch (_error) {
      return null;
    }
  });

  useEffect(() => {
    if (adminSession) {
      window.localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(adminSession));
      return;
    }

    window.localStorage.removeItem(ADMIN_SESSION_KEY);
  }, [adminSession]);

  const addToCart = (product) => {
    setCartItems((currentItems) => {
      const existing = currentItems.find((item) => item.id === product.id);

      if (existing) {
        return currentItems.map((item) => (
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        ));
      }

      return [...currentItems, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (id) => {
    setCartItems((currentItems) => currentItems.filter((item) => item.id !== id));
  };

  const updateQuantity = (id, quantity) => {
    if (quantity <= 0) {
      removeFromCart(id);
      return;
    }

    setCartItems((currentItems) => currentItems.map((item) => (
      item.id === id ? { ...item, quantity } : item
    )));
  };

  const clearCart = () => {
    setCartItems([]);
  };

  const registerAccount = async ({ fullName, email, password }) => {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fullName,
        email,
        password
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'Failed to register account.');
    }

    return data;
  };

  const loginAccount = async ({ email, password }) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email,
        password
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'Failed to log in.');
    }

    return data;
  };

  const submitOrder = async (payload) => {
    const subtotal = payload.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const shipping = payload.shipping ?? 0;

    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        ...payload,
        items: payload.items,
        subtotal,
        shipping,
        total: subtotal + shipping,
        currency: payload.currency || 'USD'
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || 'Failed to submit order.');
    }

    return response.json();
  };

  const authorizeApplePay = async (payload) => {
    const response = await fetch('/api/payments/apple-pay/authorize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'Failed to authorize Apple Pay.');
    }

    return data;
  };

  const loginAdmin = async ({ email, password }) => {
    const response = await fetch('/api/auth/admin/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email,
        password
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'Failed to log in as admin.');
    }

    setAdminSession({
      user: data.user,
      token: data.token
    });
    return data;
  };

  const logoutAdmin = () => {
    setAdminSession(null);
  };

  const fetchAdminOrders = async () => {
    const response = await fetch('/api/admin/orders', {
      headers: {
        Authorization: `Bearer ${adminSession?.token || ''}`
      }
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'Failed to load admin orders.');
    }

    return data;
  };

  const updateAdminOrderStatus = async (orderId, orderStatus) => {
    const response = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminSession?.token || ''}`
      },
      body: JSON.stringify({
        orderStatus
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'Failed to update order status.');
    }

    return data;
  };

  return (
    <Router>
      <Routes>
        <Route
          path="/"
          element={(
            <Storefront
              cartItems={cartItems}
              showCart={showCart}
              setShowCart={setShowCart}
              addToCart={addToCart}
              updateQuantity={updateQuantity}
              removeFromCart={removeFromCart}
              clearCart={clearCart}
              registerAccount={registerAccount}
              loginAccount={loginAccount}
              authorizeApplePay={authorizeApplePay}
              submitOrder={submitOrder}
              adminUser={adminSession?.user || null}
            />
          )}
        />
        <Route
          path="/admin"
          element={(
            <AdminPortal
              adminUser={adminSession?.user || null}
              loginAdmin={loginAdmin}
              logoutAdmin={logoutAdmin}
              fetchAdminOrders={fetchAdminOrders}
              updateAdminOrderStatus={updateAdminOrderStatus}
            />
          )}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
