import React from 'react';
import '../styles/Hero.css';

const Hero = () => {
  return (
    <section className="hero" id="home">
      <div className="hero-overlay" />

      <svg className="hero-arches" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        {[...Array(6)].map((_, i) => (
          <ellipse
            key={i}
            cx="720"
            cy="950"
            rx={180 + i * 170}
            ry={160 + i * 130}
            fill="none"
            stroke="#c9a84c"
            strokeWidth="0.6"
            opacity={0.06 - i * 0.005}
          />
        ))}
      </svg>

      <div className="hero-content">
        <p className="hero-eyebrow">* Est. 2024 *</p>

        <div className="hero-logo-wrap">
          <img src="/logo.jpg" alt="Lost Fyles" className="hero-logo-img" />
          <div className="hero-logo-glow" />
        </div>

        <div className="hero-divider">
          <span className="hero-divider-line" />
          <span className="hero-divider-icon">*</span>
          <span className="hero-divider-line" />
        </div>

        <p className="hero-subtitle">
          LOFY COLLECTION COMING SOON!
          <br />
          All orders are PREMADE shipping ready.
        </p>

        <button
          className="cta-btn"
          onClick={() => document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' })}
        >
          Shop Collection
        </button>

        <div className="hero-stats">
          <span className="hero-brand-tag">LoFy</span>
        </div>
      </div>

      <div className="hero-scroll">
        <span>Scroll</span>
        <div className="scroll-line" />
      </div>
    </section>
  );
};

export default Hero;
