// Genera las miniaturas de los chats desde las fotos y la fuente locales.
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
const dir = 'demos-ia/assets/clave';
const messages = {
  restaurante: ['¿Mesa para dos?', '¡Reservada!'],
  clinica: ['¿Tienen citas?', '¿Qué día te va bien?'],
  hotel: ['¿Cuarto para dos?', '¿Cuántas noches?'],
  gimnasio: ['¿Qué plan elijo?', '¿Cuál es tu meta?'],
  salon: ['¿Un corte hoy?', '¿Te va a las 5?'],
  taller: ['Mi auto rechina', '¿Al frenar?'],
  inmobiliaria: ['Busco una casa', '¿En qué zona?'],
  ventas: ['¿Me cotizas?', '¿Qué quieres hacer?']
};
const data = file => readFileSync(dir+'/directorio/'+file).toString('base64');
mkdirSync(dir+'/compartir',{recursive:true});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page = await browser.newPage({viewport:{width:720,height:720}});
  for (const [slug,[a,b]] of Object.entries(messages)) {
    await page.setContent(`<meta charset="utf-8"><style>
      @font-face{font-family:Instrument;src:url(data:font/woff2;base64,${data('instrument-sans.woff2')})}
      body{margin:0;background:linear-gradient(#17100920,#17100933),url(data:image/webp;base64,${data(slug+'.webp')}) center/cover;
        display:flex;flex-direction:column;justify-content:center;height:100vh;padding:0 42px;gap:14px}
      div{color:#0c1424;font:700 55px/1.15 Instrument;letter-spacing:-1.8px;border-radius:48px 48px 48px 6px;
        width:fit-content;padding:24px 32px;background:#fffcf5;box-shadow:0 5px 20px #0002;white-space:nowrap}
      div+div{align-self:flex-end;background:#d5f9cc;border-radius:48px 48px 6px 48px}
    </style><div>${a}</div><div>${b}</div>`);
    await page.evaluate(()=>document.fonts.ready);
    if (await page.evaluate(()=>[...document.querySelectorAll('div')].some(el=>el.offsetWidth>636))) throw Error(slug);
    await page.screenshot({path:dir+'/compartir/'+slug+'.jpg',quality:82});
  }
} finally {await browser.close();}
