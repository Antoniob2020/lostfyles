import React, { useState } from 'react';
import { FiShoppingCart } from 'react-icons/fi';
import '../styles/Products.css';

const productsData = [
  { id: 1, name: 'LOFY Black Jacket', price: 55, category: 'Jackets', image: '/LOFY_Black-Jacket.png', imageFit: 'contain' },
  { id: 2, name: 'FYLES White-Tee', price: 50, category: 'T-Shirts', image: '/White-tee.jpg', imageFit: 'contain' },
  { id: 3, name: 'LOFY Black Jean Shorts', price: 50, category: 'Jeans', image: '/LOFY_Black-Jean_Shorts.png', imageFit: 'contain' },
  { id: 4, name: 'FYLES B/W TEE', price: 100, category: 'Bundle', image: '/Black_White-Tee.jpg', imageFit: 'contain' },
  { id: 5, name: 'Art Academy Jackets', price: 55, category: 'T-Shirts', image: '/Green_Black_Art_Academy.jpg' },
];

const Products = ({ addToCart }) => {
  const [filter, setFilter] = useState('All');
  const categories = ['All', ...new Set(productsData.map(p => p.category))];
  const filtered = filter === 'All' ? productsData : productsData.filter(p => p.category === filter);

  return (
    <section className="products" id="products">
      <div className="container">
        <h2 className="section-title">LATEST COLLECTION</h2>
        <div className="filter-buttons">
          {categories.map(cat => (
            <button key={cat} className={`filter-btn ${filter === cat ? 'active' : ''}`} onClick={() => setFilter(cat)}>
              {cat}
            </button>
          ))}
        </div>
        <div className="products-grid">
          {filtered.map((product, index) => (
            <div key={product.id} className={`product-card product-card-${(index % 4) + 1}`}>
              <div className="product-image">
                <img
                  src={product.image}
                  alt={product.name}
                  className={product.imageFit === 'contain' ? 'product-image-fit' : ''}
                />
                <div className="product-overlay">
                  <button className="add-to-cart-btn" onClick={() => addToCart(product)}>
                    <FiShoppingCart /> Add to Cart
                  </button>
                </div>
              </div>
              <div className="product-info">
                <h3>{product.name}</h3>
                <p className="product-category">{product.category}</p>
                <p className="product-price">${product.price}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Products;
