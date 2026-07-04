/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/**/*.{tsx,ts,jsx,js,html}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        surface: '#1A1A1A',
        border: '#2A2A2A',
        accent: '#00FF88',
        danger: '#FF4444',
        muted: '#6B7280',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      animation: {
        'pulse-ring': 'pulse-ring 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        'pulse-ring': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.5', transform: 'scale(1.02)' },
        },
      },
    },
  },
  plugins: [],
};
