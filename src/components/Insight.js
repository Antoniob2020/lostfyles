import React from 'react';

const Insight = () => {
  return (
    <section id="insight" className="relative py-28 overflow-hidden" style={{ background: 'linear-gradient(135deg, #faf7f2 0%, #f0ead6 50%, #faf7f2 100%)' }}>
      <div className="absolute top-0 inset-x-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #c9a84c40, transparent)' }} />
      <div className="absolute bottom-0 inset-x-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #c9a84c40, transparent)' }} />

      <div className="max-w-3xl mx-auto px-6 text-center">
        <p style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: '0.65rem', letterSpacing: '0.55em', textTransform: 'uppercase', color: '#c9a84c', marginBottom: '1.5rem' }}>
          * The Story *
        </p>

        <h2 style={{
          fontFamily: "'Bebas Neue', cursive",
          fontSize: 'clamp(2.5rem, 6vw, 4.5rem)',
          letterSpacing: '0.2em',
          background: 'linear-gradient(135deg, #c9a84c, #f0d060)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
          marginBottom: '1.5rem',
          lineHeight: 1
        }}>
          INSIGHT
        </h2>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', marginBottom: '2.5rem' }}>
          <div style={{ height: '1px', width: '60px', background: 'linear-gradient(90deg, transparent, #c9a84c60)' }} />
          <span style={{ color: '#c9a84c', fontSize: '0.75rem' }}>*</span>
          <div style={{ height: '1px', width: '60px', background: 'linear-gradient(90deg, #c9a84c60, transparent)' }} />
        </div>

        <p style={{
          fontFamily: "'Playfair Display', serif",
          fontSize: 'clamp(1rem, 2vw, 1.2rem)',
          lineHeight: '2',
          color: '#5a4a3a',
          fontStyle: 'italic',
          maxWidth: '680px',
          margin: '0 auto 3rem'
        }}>
          Lost Fyles is a new and upcoming brand that aims to please every customer while putting them in the latest fashion.
          This brand is called Lost Fyles because once we drop a piece you will never see it dropped again unless highly recommended.
          We thank you for your support - hope to see y&apos;all in the latest.
        </p>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem' }}>
          <div style={{ height: '1px', width: '40px', background: 'linear-gradient(90deg, transparent, #c9a84c40)' }} />
          <span style={{ color: '#c9a84c80', fontSize: '1rem' }}>*</span>
          <div style={{ height: '1px', width: '40px', background: 'linear-gradient(90deg, #c9a84c40, transparent)' }} />
        </div>
      </div>
    </section>
  );
};

export default Insight;
