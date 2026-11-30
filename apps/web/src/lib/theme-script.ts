// Runs inline in <head> before the first paint (root layout), so a dark choice never flashes white.
// Light unless the visitor chose Dark, or System while their device is dark. Kept tiny and
// dependency-free; lib/theme.ts takes over once the page is running.
export const THEME_KEY = 'fe-theme';

export const THEME_SCRIPT = `(function(){try{var m=localStorage.getItem('${THEME_KEY}');var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.dataset.theme=d?'dark':'light';r.style.colorScheme=d?'dark':'light';}catch(e){}})();`;
