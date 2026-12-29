/* Runs before the first paint, so a page in dark mode never flashes white. The choice itself is in src/look.ts.
   Nobody chose yet: Ruby, light. Super Admin always keeps the JewelCare colours. */
if (!/^\/admin\/?$/.test(location.pathname)) {
  var look = [];
  try { look = (localStorage.getItem('look') || '').split(' '); } catch (e) { /* storage is blocked: the default look is shown */ }
  document.documentElement.dataset.theme = look[1] ? look[0] : 'ruby'; document.documentElement.dataset.mode = look[1] || 'light';
}
