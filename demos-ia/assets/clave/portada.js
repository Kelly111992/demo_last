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
  document.querySelector('#case').textContent = demo.querySelector('strong').textContent;
  document.querySelector('#position').textContent = String(demos.indexOf(demo) + 1).padStart(2, '0') + ' / 08';
  openDemo.textContent = 'Abrir chat de ' + demo.querySelector('strong').textContent.toLowerCase();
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
document.querySelector('a[href="#sitios"]').addEventListener('click', () => { services.open = true; });
window.addEventListener('hashchange', revealService);
revealService();

// El visitante revisa la pregunta en el chat antes de enviarla.
function prepareExample(event) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const demo = demos.find(link => link.href === event.currentTarget.href);
  if (!demo) return;
  try {
    sessionStorage.setItem('clave:ejemplo', JSON.stringify({
      path: demo.pathname,
      message: demo.dataset.example.slice(1, -1),
      created: Date.now()
    }));
  } catch { /* La navegación funciona también con almacenamiento desactivado. */ }
}
for (const link of [...demos, openDemo]) link.addEventListener('click', prepareExample);

const objective = document.querySelector('#objetivo');
function updateProposal() {
  const message = 'Hola, CLAVE.AI. Vi las demos y quiero ' + objective.value + '. ¿Podemos hablar de mi proyecto?';
  document.querySelector('.proposal').href = 'https://wa.me/523318213624?text=' + encodeURIComponent(message);
}
objective.addEventListener('change', updateProposal);
updateProposal();
