const demos = [...document.querySelectorAll('#agentsGrid .demo')];
const filter = document.querySelector('#agentes select');
const photo = document.querySelector('#pvImg');
const example = document.querySelector('aside blockquote');
const description = document.querySelector('aside p');
const openDemo = document.querySelector('#pvGo');

function preview(demo) {
  if (demo.classList.contains('chosen')) return;
  for (const link of demos) link.classList.toggle('chosen', link === demo);
  photo.src = demo.querySelector('img').src;
  example.textContent = demo.dataset.example;
  description.textContent = demo.dataset.description;
  openDemo.href = demo.href;
  openDemo.textContent = 'Probar la demo de ' + demo.querySelector('strong').textContent.toLowerCase();
}

for (const demo of demos) {
  demo.addEventListener('pointerenter', () => preview(demo));
  demo.addEventListener('focus', () => preview(demo));
}

function filterDemos() {
  for (const demo of demos) {
    demo.hidden = filter.value !== 'all' && filter.value !== demo.dataset.sector;
  }
  preview(demos.find(demo => !demo.hidden));
}

filter.hidden = false;
filter.addEventListener('change', filterDemos);
filterDemos();

// Los enlaces anteriores a servicios siguen funcionando dentro del desplegable.
const services = document.querySelector('#mas');
function revealService() {
  const target = document.getElementById(location.hash.slice(1));
  if (target && services.contains(target)) {
    services.open = true;
    target.scrollIntoView();
  }
}
document.querySelector('.more').addEventListener('click', () => { services.open = true; });
window.addEventListener('hashchange', revealService);
revealService();
