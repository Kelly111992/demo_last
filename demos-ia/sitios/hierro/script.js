const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const nav = $(".main-nav");
$("[data-menu]")?.addEventListener("click", () => nav?.classList.toggle("open"));
$$('.main-nav a').forEach((link) => link.addEventListener('click', () => nav?.classList.remove('open')));

const searchPanel = $("[data-search-panel]");
const catalog = $$(".product-card");
const saved = new Set();
const result = $(".catalog-status");
let favoritesOnly = false;
let query = "";
const fold = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

function filterCatalog() {
  let count = 0;
  for (const product of catalog) {
    const selected = saved.has(product.dataset.id);
    const toggle = $(".product-image button", product);
    toggle.textContent = selected ? "♥" : "♡";
    toggle.setAttribute("aria-pressed", String(selected));
    toggle.setAttribute("aria-label", "Favorito " + product.dataset.brand + " " + product.dataset.name);
    const words = fold($(".product-info", product).textContent + " " + $(".product-photo", product).alt);
    product.hidden = favoritesOnly ? !selected : !fold(query).split(/\s+/).every(word => words.includes(word));
    if (!product.hidden) count++;
  }
  $(".saved-filter").textContent = "Favoritos (" + saved.size + ")";
  $$("[data-favorites]").forEach(button => button.setAttribute("aria-pressed", String(favoritesOnly)));
  result.hidden = !favoritesOnly && !query;
  $("span", result).textContent = favoritesOnly
    ? (count ? "Tus herramientas favoritas" : "Marca el corazón de una herramienta para guardarla aquí.")
    : (count ? "Resultados para " : "Sin resultados para ") + query;
}
for (const product of catalog) {
  $(".product-image button", product).onclick = () => {
    const id = product.dataset.id;
    if (saved.has(id)) saved.delete(id);
    else saved.add(id);
    filterCatalog();
  };
}
function showCatalog(favorites, term = "") {
  favoritesOnly = favorites;
  query = term;
  searchPanel.classList.add("hidden");
  filterCatalog();
  $("#productos").scrollIntoView();
}
$$("[data-favorites]").forEach(button => button.onclick = () => showCatalog(!favoritesOnly));
$("button", result).onclick = () => showCatalog(false);
$("[data-search]").onclick = () => {
  searchPanel.classList.toggle("hidden");
  if (!searchPanel.classList.contains("hidden")) $("#site-search").focus();
};
searchPanel.onsubmit = event => {
  event.preventDefault();
  showCatalog(false, $("#site-search").value.trim());
};
filterCatalog();

// Los carteles conservan la composición en modo de ahorro y movimiento reducido.
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const videos = $$("video[muted]");
const updateVideo = video => {
  if (motion.matches || navigator.connection?.saveData || !video.inView) video.pause();
  else video.play().catch(() => {});
};
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    entry.target.inView = entry.isIntersecting;
    updateVideo(entry.target);
  }
});
videos.forEach(video => observer.observe(video));
motion.addEventListener("change", () => videos.forEach(updateVideo));

const cart = [];
const overlay = $("[data-overlay]");
const formatMoney = (value) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(value);

function renderCart() {
  $("[data-empty] h3").textContent = "Tu taller está vacío";
  $("[data-empty] p").textContent = "Agrega equipo y vuelve al trabajo.";
  const count = cart.length;
  const badge = $("[data-cart-count]");
  badge.textContent = count;
  badge.classList.toggle("hidden", !count);
  $("[data-drawer-count]").textContent = `(${count})`;
  $("[data-empty]").classList.toggle("hidden", !!count);
  $("[data-cart-items]").classList.toggle("hidden", !count);
  $("[data-cart-total]").classList.toggle("hidden", !count);
  $("[data-total]").textContent = formatMoney(cart.reduce((sum, item) => sum + item.price, 0));
  $("[data-cart-items]").innerHTML = cart.map((item, index) => `<div class="cart-item"><div class="cart-thumb"><img src="${item.image}" alt=""></div><div><h3>${item.brand} ${item.name}</h3><p>${formatMoney(item.price)}</p></div><button data-remove="${index}" aria-label="Eliminar ${item.brand} ${item.name}">×</button></div>`).join("");
  $$('[data-remove]').forEach((button) => button.addEventListener('click', () => { cart.splice(Number(button.dataset.remove), 1); renderCart(); }));
}

$$('[data-add]').forEach((button) => button.addEventListener('click', () => {
  const product = button.closest('.product-card');
  cart.push({ brand: product.dataset.brand, name: product.dataset.name, price: Number(product.dataset.price), image: product.dataset.image });
  renderCart();
  overlay.classList.remove('hidden');
}));
$("[data-cart-open]")?.addEventListener("click", () => overlay?.classList.remove("hidden"));
$("[data-cart-close]")?.addEventListener("click", () => overlay?.classList.add("hidden"));
overlay?.addEventListener("click", (event) => { if (event.target === overlay) overlay.classList.add("hidden"); });

const videoModal = $("[data-video-modal]");
const modalVideo = $("video", videoModal);
$$('[data-video-open]').forEach((button) => button.addEventListener('click', () => {
  videoModal.classList.remove('hidden');
  modalVideo.currentTime = 0;
  modalVideo.play().catch(() => {});
}));
$("[data-video-close]")?.addEventListener("click", () => {
  modalVideo.pause();
  videoModal.classList.add("hidden");
});

$$('form').forEach((form) => {
  if (!form.matches('[data-search-panel]')) form.addEventListener('submit', (event) => event.preventDefault());
});

renderCart();

$('[data-finish]').onclick = () => {
  const amount = $('[data-total]').textContent;
  cart.length = 0;
  renderCart();
  $('[data-empty] h3').textContent = 'Pedido de ejemplo completado';
  $('[data-empty] p').textContent = 'Total de ' + amount + '. Sin cargos.';
};
$('.newsletter form').addEventListener('submit', event => {
  event.currentTarget.reset();
  $('.newsletter p').textContent = 'Suscripción de ejemplo. No se guardó tu correo.';
});
