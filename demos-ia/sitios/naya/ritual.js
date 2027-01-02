// El ritual avanza con el scroll: se rasga el sobre, cae el polvo y el agua toma color.
// Todo sale del avance (0 a 1) de la sección: el mismo lugar de la página da siempre el mismo cuadro, hacia abajo o de regreso.
(() => {
  const section = document.querySelector("#ritual");
  const pin = section?.querySelector("[data-ritual-pin]");
  const scene = section?.querySelector("[data-ritual-scene]");
  if (!scene) return;

  const part = (name) => scene.querySelector(`[data-${name}]`);
  const halo = part("halo"), glass = part("vaso"), ink = part("tinta"), full = part("lleno"), bubbles = part("burbujas");
  const surface = part("superficie"), ripples = part("ondas"), powder = part("polvo"), packet = part("sobre"), strip = part("tira");

  const span = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  const soft = (t) => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;
  // Azar fijo: siempre los mismos granos en los mismos lugares
  const seed = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

  // Avance de cada momento
  const AT = { tear: [0.05, 0.2], tilt: [0.22, 0.38], pour: [0.38, 0.66], dye: [0.42, 0.76], leave: [0.67, 0.78], rise: [0.76, 0.95] };
  const STEPS = [0.03, 0.36, 0.76];

  const add = (parent, tag, attrs) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    parent.append(node);
    return node;
  };
  const grains = Array.from({ length: 170 }, (_, i) => ({ start: seed(i + 1) * 0.88, drift: seed(i + 401) - 0.5, node: add(powder, "circle", { r: (1.5 + seed(i + 701) * 2.6).toFixed(2), opacity: 0 }) }));
  const plumes = Array.from({ length: 16 }, (_, i) => ({ start: (i / 16) * 0.5, side: seed(i + 201) - 0.5, deep: 0.45 + seed(i + 231) * 0.55, size: 34 + seed(i + 261) * 40, node: add(ink, "ellipse", { fill: "url(#rt-tinta)", opacity: 0 }) }));
  const waves = [0, 1, 2].map(() => add(ripples, "ellipse", { cx: 300, cy: 412, opacity: 0 }));
  const fizz = Array.from({ length: 16 }, (_, i) => ({ x: 225 + seed(i + 301) * 150, from: seed(i + 331), node: add(bubbles, "circle", { r: (1.2 + seed(i + 361) * 2).toFixed(2), opacity: 0 }) }));

  const draw = (p) => {
    const tear = soft(span(p, ...AT.tear)), tilt = soft(span(p, ...AT.tilt)), leave = soft(span(p, ...AT.leave));
    const pour = span(p, ...AT.pour), dye = span(p, ...AT.dye), rise = soft(span(p, ...AT.rise));

    // El sobre se rasga, se inclina hasta dejar la boca sobre el vaso y sale
    packet.setAttribute("transform", `translate(${mix(300, 405, tilt) + leave * 160} ${mix(170, 228, tilt) - leave * 170}) rotate(${-130 * tilt + 24 * leave})`);
    packet.setAttribute("opacity", 1 - leave);
    strip.setAttribute("transform", `translate(${300 + tear * 150} ${36 - Math.sin(tear * Math.PI) * 6 + tear * 60}) rotate(${tear * 74})`);
    strip.setAttribute("opacity", 1 - span(p, 0.15, 0.22));

    // El polvo cae con aceleración, de la boca del sobre a la superficie
    for (const g of grains) {
      const t = span(pour, g.start, g.start + 0.12);
      g.node.setAttribute("cx", 300 + g.drift * mix(20, 64, t));
      g.node.setAttribute("cy", mix(320, 412, t * t));
      g.node.setAttribute("opacity", t > 0 && t < 1 ? 0.95 : 0);
    }
    waves.forEach((wave, i) => {
      const t = (pour * 5 + i / 3) % 1;
      wave.setAttribute("rx", 10 + t * 84); wave.setAttribute("ry", 1.5 + t * 8.5);
      wave.setAttribute("opacity", pour > 0.03 && pour < 1 ? (1 - t) * 0.55 : 0);
    });

    // El color baja en nubes y al final se empareja
    for (const c of plumes) {
      const t = soft(span(dye, c.start, c.start + 0.5));
      c.node.setAttribute("cx", 300 + c.side * 150 * t + Math.sin(t * 5 + c.side * 9) * 12);
      c.node.setAttribute("cy", 405 + c.deep * 255 * t);
      c.node.setAttribute("rx", c.size * (0.25 + t * 0.95)); c.node.setAttribute("ry", c.size * (0.35 + t * 1.15));
      c.node.setAttribute("opacity", Math.min(1, t * 6));
    }
    full.setAttribute("opacity", 0.94 * soft(span(dye, 0.45, 1)));
    const red = span(dye, 0.2, 0.9);
    surface.setAttribute("fill", `rgb(${mix(232, 201, red)} ${mix(238, 80, red)} ${mix(234, 91, red)})`);
    surface.setAttribute("opacity", mix(0.3, 0.75, red));

    // El vaso queda listo al centro
    glass.setAttribute("transform", `translate(300 ${520 - 150 * rise}) scale(${1 + 0.32 * rise}) translate(-300 -520)`);
    halo.setAttribute("opacity", mix(0.25 * dye, 1, rise));
    for (const f of fizz) {
      const t = (f.from + rise * 0.9) % 1;
      f.node.setAttribute("cx", f.x); f.node.setAttribute("cy", 668 - t * 250);
      f.node.setAttribute("opacity", 0.6 * rise * Math.sin(t * Math.PI));
    }
    pin.dataset.step = STEPS.filter((at) => p >= at).length;
  };

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  const paint = () => {
    frame = 0;
    section.classList.toggle("is-scrubbed", !still.matches);
    draw(still.matches ? 1 : span(-section.getBoundingClientRect().top, 0, section.offsetHeight - pin.offsetHeight));
  };
  const ask = () => { frame ||= requestAnimationFrame(paint); };

  paint();
  // Solo escucha el scroll mientras la sección está en pantalla
  new IntersectionObserver(([entry]) => {
    removeEventListener("scroll", ask);
    if (entry.isIntersecting) addEventListener("scroll", ask, { passive: true });
    ask();
  }).observe(section);
  addEventListener("resize", ask);
  still.addEventListener("change", ask);
})();
