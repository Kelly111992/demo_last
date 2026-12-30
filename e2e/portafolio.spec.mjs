import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.includes('/api/')) return route.fulfill({json:{ok:true}});
    return url.startsWith(baseURL) ? route.continue() : route.abort();
  });
});

test('ejemplo editable y reintento sin duplicar el historial @celular', async ({ page }) => {
  const requests = [];
  await page.route('**/api/chat', route => {
    requests.push(route.request().postDataJSON().messages);
    return requests.length === 1 ? route.fulfill({status: 503, json: {error:'error interno'}})
      : route.fulfill({json:{content:[{text:'Respuesta de prueba'}]}});
  });
  await page.goto('/');
  await page.locator('.demo[href*="taller"]').click();
  const input = page.locator('#chatInput');
  await expect(input).toHaveValue(/frenar/);
  expect(requests).toHaveLength(0);
  await input.fill('Quiero una revisión');
  await page.locator('.send-btn').click();
  await page.locator('.retry-message').click();
  await expect(page.locator('#chatMessages')).toContainText('Respuesta de prueba');
  expect(requests[1]).toEqual([{role:'user',content:'Quiero una revisión'}]);
});

test('muestra seis sitios y prepara la consulta sin enviarla @celular', async ({ page }) => {
  await page.goto('/');
  await page.locator('a[href="#sitios"]').click();
  const images = page.locator('.sites img');
  await expect(images).toHaveCount(6);
  for (const img of await images.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
  }
  await page.selectOption('#objetivo', {label:'crear un sitio web'});
  const contact = new URL(await page.locator('.proposal').getAttribute('href'));
  expect(contact.searchParams.get('text')).toContain('crear un sitio web');
});

test('hotel suma noches y extras y descarta fechas inválidas @celular', async ({ page,isMobile }) => {
  await page.clock.setFixedTime(new Date('2027-02-02T15:00:00Z'));
  await page.goto('/demos/hotel/index.html');
  const tab = key => page.locator('.cnav [data-k='+key+']').click();
  if (isMobile) await tab('s');
  await page.fill('#checkinDate','2027-02-06');
  await page.fill('#checkoutDate','2027-02-09');
  const choose = page.locator('[data-room="deluxe"] button');
  await expect(choose).toContainText('7,200');
  await choose.click();
  await page.locator('[data-extra="desayuno"]').click();
  await expect(page.locator('.booking-total')).toHaveText('$8,340');
  await page.locator('#bookingProgress button').click();
  await expect(page.locator('.booking-folio')).toBeVisible();
  if (isMobile) await tab('s');
  await page.fill('#checkoutDate','2027-02-05');
  await expect(page.locator('#nightsDisplay')).toContainText('posterior');
  await expect(page.locator('.booking-total')).toHaveCount(0);
  await expect(page.locator('.booking-folio')).toHaveCount(0);
});

test('clínica permite elegir horario y confirmar con datos de ejemplo @celular', async ({page,isMobile}) => {
  await page.clock.setFixedTime(new Date('2027-02-06T13:00:00Z'));
  await page.goto('/demos/clinica/index.html');
  if (isMobile) await page.locator('.cnav [data-k=s]').click();
  await page.locator('.service-card').first().press('Enter');
  await expect(page.locator('.visit-date')).toContainText('lunes');
  await expect(page.locator('.slot-btn:visible')).toHaveCount(3);
  await page.locator('.slot-btn').nth(1).click();
  await page.locator('#visit button').click();
  await expect(page.locator('#appointmentDisplay')).toContainText('10:00');
  await expect(page.locator('#appointmentDisplay')).toContainText('Ana López');
  await page.locator('#changeService').click();
  await page.locator('.service-card').nth(1).click();
  await expect(page.locator('#visit')).toBeHidden();
  await expect(page.locator('#appointmentDisplay')).toBeEmpty();
});

for (const site of ['brasa','vertice']) {
  test(site + ' permite confirmar y modificar una visita de ejemplo @celular', async ({page}) => {
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/sitios/'+site+'/index.html');
    await page.locator(site==='brasa' ? '.book' : '.visit-property').first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const choice = site==='brasa' ? '2 personas' : 'Villa Sereno';
    await expect(dialog.locator('[name=choice]')).toHaveValue(choice);
    await dialog.locator('form button').click();
    await expect(dialog.getByRole('status')).toContainText(choice);
    await dialog.getByText('Cambiar selección').click();
    await expect(dialog.locator('form')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
}

for (const [site,add,finish,summary] of [
  ['hierro','[data-add]','[data-finish]','[data-empty]'],
  ['lumina','[data-add]','#checkout','#cart-status'],
  ['naya','[data-add-to-cart]','[data-checkout]','[data-cart-empty]']
]) {
  test(site + ' completa la compra sin cobrar @celular',async ({page})=>{
    await page.emulateMedia({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('/sitios/'+site+'/index.html');
    await page.locator(add+':visible').first().click({timeout:7000});
    if (site==='naya') {
      await page.locator('[data-more]').click({timeout:5000});
      await expect(page.locator('[data-cart-total]')).toContainText('1,380');
      await page.locator('[data-less]').click();
    }
    await page.locator(finish).click({timeout:6000});
    await expect(page.locator(summary)).toContainText('Sin cargos');
    expect(errors).toEqual([]);
  });
}

test('Hierro filtra favoritos y permite volver al catálogo @celular', async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/sitios/hierro/index.html');
  await page.locator('.product-image button').first().click();
  await page.locator('.saved-filter').click();
  await expect(page.locator('.product-card:visible')).toHaveCount(1);
  await page.locator('.catalog-status button').click();
  await expect(page.locator('.product-card:visible')).toHaveCount(4);
});

test('avisa si la respuesta llega en otra pestaña de la demo @celular', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/demos/taller/index.html');
  await page.locator('.cnav [data-k=s]').click();
  const item = page.locator('.service-row').first();
  await item.press('Enter');
  await expect(item).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>ClaveAI.addBubble('Respuesta nueva','bot'));
  const chat = page.locator('.cnav [data-k=c]');
  await expect(chat).toHaveClass(/unread/);
  await chat.click();
  await expect(chat).not.toHaveClass(/unread/);
  await expect(page.locator('#chatMessages')).toContainText('Respuesta nueva');
});
