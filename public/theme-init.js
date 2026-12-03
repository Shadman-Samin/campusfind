'use strict';
// Runs before styles load, so an explicitly saved theme never flashes its opposite.
try {
    const saved = localStorage.getItem('campusfind-network-theme');
    document.documentElement.dataset.theme = ['light', 'dark'].includes(saved) ? saved : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.lang = localStorage.getItem('campusfind-language') === 'bn' ? 'bn' : 'en';
} catch {
    document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
