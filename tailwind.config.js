/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0a0a0f',
        void: '#050508',
        ash: '#1a1a2e',
        bone: '#e8e0d0',
        parchment: '#f0ead6',
        gold: '#c9a84c',
        'gold-light': '#e8c96a',
        crimson: '#8b0000',
        'crimson-light': '#b22222',
        mist: '#9090a0',
      },
      fontFamily: {
        gothic: ['"Cinzel Decorative"', 'serif'],
        serif: ['"Cinzel"', 'serif'],
        body: ['"Cormorant Garamond"', 'serif'],
      },
      backgroundImage: {
        'gothic-gradient': 'linear-gradient(135deg, #0a0a0f 0%, #1a0a1a 50%, #0a0a0f 100%)',
        'gold-gradient': 'linear-gradient(135deg, #c9a84c 0%, #e8c96a 50%, #c9a84c 100%)',
      },
      animation: {
        'flicker': 'flicker 3s infinite',
        'float': 'float 6s ease-in-out infinite',
        'glow-pulse': 'glowPulse 2s ease-in-out infinite',
      },
      keyframes: {
        flicker: {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0.85 },
          '75%': { opacity: 0.95 },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-12px)' },
        },
        glowPulse: {
          '0%, 100%': { boxShadow: '0 0 10px rgba(201,168,76,0.3)' },
          '50%': { boxShadow: '0 0 30px rgba(201,168,76,0.7)' },
        },
      },
    },
  },
  plugins: [],
};
