/* Runs before the first paint, so a page in dark mode never flashes white. The choice itself is in src/look.ts. */
try {
  var look = (localStorage.getItem('look') || '').split(' ');
  if (look[1] && !/^\/admin\/?$/.test(location.pathname)) { document.documentElement.dataset.theme = look[0]; document.documentElement.dataset.mode = look[1]; }
} catch (e) { /* storage is blocked: the default look is shown */ }
