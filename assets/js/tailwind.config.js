// Tailwind Play CDN 設定（品牌色與字體）。之後若改用 Tailwind CLI 建置，可直接搬到 tailwind.config.js。
tailwind.config = {
  theme: {
    extend: {
      colors: {
        cream: '#FAF7F2',
        parchment: '#F3EDE2',
        espresso: '#2C221E',
        wood: '#8B5E3C',
        'wood-dark': '#6E472B',
        forest: '#2E473B',
        'forest-light': '#3F6051',
      },
      fontFamily: {
        sans: ['"Noto Sans TC"', 'Inter', 'sans-serif'],
        serif: ['"Playfair Display"', '"Noto Sans TC"', 'serif'],
      },
    },
  },
};
