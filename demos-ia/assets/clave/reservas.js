// Simulación local. Las visitas y las mesas nunca se envían a un servicio externo.
(() => {
  const table = !!document.querySelector('#reservar');
  const dialog = document.createElement('dialog');
  dialog.className = 'visit-dialog';
  dialog.setAttribute('aria-labelledby', 'visit-label');
  dialog.innerHTML = `
    <button type="button" class="visit-close" aria-label="Cerrar">×</button>
    <small>${table ? 'BRASA' : 'VÉRTICE'} · DEMO</small>
    <h2 id="visit-label">${table ? 'Reserva tu mesa' : 'Agenda tu visita'}</h2>
    <form>
      <label>${table ? 'Comensales' : 'Propiedad'}<select name="choice"></select></label>
      <label>Fecha<select name="day"></select></label>
      <label>Horario<select name="hour"></select></label>
      <p>Simulación sin compromiso. No se enviará ninguna solicitud.</p>
      <button class="visit-submit">Confirmar ejemplo</button>
    </form>
    <div hidden role="status"><p></p><button class="visit-submit" type="button">Cambiar selección</button></div>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const result = dialog.querySelector('[role=status]');
  const {choice, day, hour} = form.elements;
  const cards = [...document.querySelectorAll('#props .prop')];
  const choices = table ? ['1 persona','2 personas','3 personas','4 personas','5 personas','6 personas']
    : ['Casa Palma', ...cards.map(card => card.querySelector('h4').textContent)];
  choices.forEach(label => choice.add(new Option(label, label)));
  choice.selectedIndex = table ? 1 : 0;
  const date = new Date();
  while (day.options.length < 7) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() === (table ? 1 : 0)) continue;
    day.add(new Option(date.toLocaleDateString('es-MX',{weekday:'long', day:'numeric', month:'long'}), String(date.getDay())));
  }
  function hours() {
    hour.replaceChildren();
    const times = !table ? ['10:00','12:30','16:00'] : day.value === '0' ? ['14:00','16:00','18:00','20:00'] : ['18:00','19:30','21:00'];
    times.forEach(t => hour.add(new Option(t,t)));
  }
  day.onchange = hours;
  hours();
  function edit() {
    result.hidden = true;
    form.hidden = false;
    choice.focus();
  }
  function open(index) {
    if (index !== undefined) choice.selectedIndex = index;
    dialog.showModal();
    edit();
  }
  form.onsubmit = event => {
    event.preventDefault();
    form.hidden = true;
    result.hidden = false;
    result.querySelector('p').textContent = [choice.value, day.selectedOptions[0].text, hour.value + ' h'].join(' · ') + '. Confirmación de ejemplo.';
    result.querySelector('button').focus();
  };
  result.querySelector('button').onclick = edit;
  dialog.querySelector('.visit-close').onclick = () => dialog.close();
  document.querySelectorAll(table ? 'a[href="#reservar"]' : 'a[href="#contacto"]').forEach(link => {
    link.setAttribute('aria-haspopup','dialog');
    link.addEventListener('click', event => {
      event.preventDefault();
      open(link.closest('.feat-prop') ? 0 : undefined);
    });
  });
  cards.forEach((card,i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'visit-property';
    button.textContent = 'Agendar visita →';
    button.setAttribute('aria-label', 'Agendar visita a ' + choices[i+1]);
    card.append(button);
    card.onclick = () => open(i+1);
  });
})();
