// Mantiene el espacio de las fotos externas si el proveedor no responde.
(() => {
  function fallback(img) {
    if (!(img instanceof HTMLImageElement) || !img.src.startsWith('https://images.unsplash.com/')) return;
    const parent = img.closest('.tcard, .member, .story');
    const name = parent?.querySelector('.nm, h3, h4')?.textContent || img.alt.replace(/^Retrato de /, '');
    if (!parent && !img.closest('.chef-img')) {
      if (img.closest('.process-image, .slide') || img.matches('.closing-bg')) img.src = 'detalle.webp';
      else img.style.display = 'none';
      return;
    }
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#ded3c1"/><text x="100" y="117" text-anchor="middle" font-family="serif" font-size="52" fill="#43382b">' + initials.replace(/[^A-ZÁÉÍÓÚÑ]/g, '') + '</text></svg>';
    img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  document.addEventListener('error', event => fallback(event.target), true);
  for (const img of document.images) if (img.complete && !img.naturalWidth) fallback(img);
})();
