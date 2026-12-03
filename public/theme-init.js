(() => {
  // Nocturne is dark only.
  document.documentElement.dataset.theme = 'dark';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0D1618');
})();
