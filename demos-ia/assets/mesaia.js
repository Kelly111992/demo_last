/**
 * ClaveAI — SDK compartido para todos los demos
 * Maneja llamadas al backend, historial de conversación y UI del chat
 */

const ClaveAI = (() => {

  // ── Configuración ────────────────────────────
  const API_URL = window.location.hostname === 'localhost'
    ? 'http://localhost:3000/api/chat'
    : '/api/chat';

  // ── Estado ───────────────────────────────────
  let history = [];
  let isLoading = false;
  let systemPrompt = '';
  let onReplyCallback = null;

  // ── Inicializar ──────────────────────────────
  function init({ system, onReply, welcomeMessage }) {
    systemPrompt = system;
    onReplyCallback = onReply;
    history = [];
    seguirAlFinal();
    const container = document.getElementById('chatMessages');
    container?.setAttribute('role', 'log');
    container?.setAttribute('aria-label', 'Conversación');
    const input = document.getElementById('chatInput');
    let draft;
    try {
      draft = JSON.parse(sessionStorage.getItem('clave:ejemplo'));
      sessionStorage.removeItem('clave:ejemplo');
    } catch { /* El almacenamiento es opcional. */ }
    if (input && draft?.path === location.pathname && Date.now() - draft.created < 60000 && typeof draft.message === 'string') {
      input.value = draft.message;
      requestAnimationFrame(() => autoResize(input));
      const hint = document.createElement('div');
      hint.className = 'draft-hint';
      hint.innerHTML = '<span>Ejemplo editable</span><button type="button">Borrar ejemplo</button>';
      input.parentElement.before(hint);
      hint.querySelector('button').onclick = () => {
        input.value = '';
        autoResize(input);
        hint.remove();
        input.focus();
      };
      input.addEventListener('input', () => hint.remove(), { once: true });
    }

    if (welcomeMessage) {
      addBubble(welcomeMessage, 'bot');
    }
  }

  // ── Enviar mensaje ───────────────────────────
  async function send(text) {
    if (!text.trim() || isLoading) return;
    isLoading = true;

    const startTime = Date.now();
    const minThinkMs = 400 + Math.random() * 800;

    const hint = document.querySelector('.draft-hint');
    if (hint) {
      const input = document.getElementById('chatInput');
      input.value = '';
      input.style.height = 'auto';
      hint.remove();
    }
    const submit = document.querySelector('.send-btn');
    if (submit) submit.disabled = true;
    document.querySelector('.retry-message')?.remove();
    addBubble(text, 'user');
    hideQuickReplies();
    showTyping();

    const turn = { role: 'user', content: text };
    history.push(turn);

    // Soporte para system prompt dinámico (función o string)
    try {
      const currentSystem = typeof systemPrompt === 'function' ? systemPrompt() : systemPrompt;
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, system: currentSystem }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const data = await res.json();

      if (data.error) throw new Error(data.error);

      // Normaliza las acciones: "[ SERVICE: corte ]" → "[SERVICE:corte]" (los modelos a veces meten espacios).
      const reply = (data.content?.[0]?.text || '')
        .replace(/\[\s+(?=[A-ZÁÉÍÓÚÑ])/g, '[')
        .replace(/\[([A-ZÁÉÍÓÚÑ_]{3,})\s*:\s*/g, '[$1:')
        .replace(/(\[[A-ZÁÉÍÓÚÑ_]{3,}[^\]\n]*?)\s+\]/g, '$1]');
      history.push({ role: 'assistant', content: reply });

      // onReply puede transformar la respuesta (ej: ejecutar comandos y devolver texto limpio)
      let displayText = reply;
      if (onReplyCallback) {
        const transformed = onReplyCallback(reply);
        if (typeof transformed === 'string') displayText = transformed;
      }
      // Ninguna acción interna se le muestra al cliente, aunque la demo no la conozca.
      displayText = displayText.replace(/\[[A-ZÁÉÍÓÚÑ_]{3,}(?::[^\]\n]*)?\]/g, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

      // Fallback ante respuesta vacía:
      // - reply crudo vacío = el modelo no respondió (p. ej. rate limit) → pedir reintento amable.
      // - reply tenía contenido pero quedó vacío tras limpiar comandos = fue una acción → "¡Listo!".
      if (!displayText || !displayText.trim()) {
        displayText = (!reply || !reply.trim())
          ? 'Perdón, me quedé pensando un momento. ¿Me lo repites, por favor?'
          : '¡Listo! ✓';
      }

      const elapsed = Date.now() - startTime;
      if (elapsed < minThinkMs) await new Promise(r => setTimeout(r, minThinkMs - elapsed));

      removeTyping();
      addBubble(displayText, 'bot');

    } catch (err) {
      const elapsed = Date.now() - startTime;
      if (elapsed < minThinkMs) await new Promise(r => setTimeout(r, minThinkMs - elapsed));
      removeTyping();
      console.error('ClaveAI error:', err);
      if (history.at(-1) === turn) {
        history.pop();
        addBubble('No recibí respuesta. Puedes volver a intentar con el mismo mensaje.', 'bot');
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'retry-message';
        retry.textContent = 'Reintentar';
        retry.onclick = () => send(text);
        const messages = document.getElementById('chatMessages');
        messages.querySelector('.msg:last-child .msg-bubble')?.append(retry);
        messages.scrollTop = messages.scrollHeight;
      } else {
        addBubble('Revisa el resumen de la demo antes de continuar.', 'bot');
      }
    } finally {
      if (submit) submit.disabled = false;
      isLoading = false;
    }

  }

  // ── UI Helpers ───────────────────────────────
  function addBubble(text, role) {
    const container = document.getElementById('chatMessages');
    if (!container) return;

    const div = document.createElement('div');
    div.className = `msg ${role}`;

    const isUser = role === 'user';
    const avatarEl = document.getElementById('botAvatarEmoji');
    const botEmoji = avatarEl ? avatarEl.innerHTML : (window.ClaveIcon ? ClaveIcon('bot') : '');
    const userEmoji = document.getElementById('userEmoji')?.innerHTML || (window.ClaveIcon ? ClaveIcon('user') : '');

    const safe = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/`(.*?)`/g, '<code>$1</code>')
      .replace(/\n/g, '<br>');

    const time = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

    div.innerHTML = `
      <div class="msg-avatar">${isUser ? userEmoji : botEmoji}</div>
      <div class="msg-content">
        <div class="msg-bubble">${safe}</div>
        <div class="msg-time">${time}</div>
      </div>`;

    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  function showTyping() {
    const container = document.getElementById('chatMessages');
    if (!container) return;
    const div = document.createElement('div');
    div.className = 'msg bot';
    div.id = 'typingIndicator';
    div.innerHTML = `
      <div class="msg-avatar" id="botAvatarTyping">${document.getElementById('botAvatarEmoji')?.innerHTML || ''}</div>
      <div class="msg-content">
        <div class="typing-dots"><span></span><span></span><span></span></div>
      </div>`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  // Cualquier cosa que se agregue al chat (burbujas, tarjetas de pedido, citas…)
  // lo desplaza hasta el final para que lo último siempre quede a la vista.
  function bajarAlFinal() {
    const c = document.getElementById('chatMessages');
    if (c) c.scrollTop = c.scrollHeight;
  }
  function seguirAlFinal() {
    const c = document.getElementById('chatMessages');
    if (!c || c.dataset.sigueAlFinal) return;
    c.dataset.sigueAlFinal = '1';
    new MutationObserver(() => requestAnimationFrame(bajarAlFinal)).observe(c, { childList: true, subtree: true });
    window.addEventListener('resize', bajarAlFinal);
  }

  function removeTyping() {
    document.getElementById('typingIndicator')?.remove();
  }

  function hideQuickReplies() {
    const qr = document.getElementById('quickReplies');
    if (qr) qr.style.display = 'none';
  }

  function resetHistory() {
    history = [];
  }

  // Anota en el historial algo que el agente dijo fuera de la IA (p. ej. una
  // pregunta de la página), para que en el siguiente turno la IA sepa que se preguntó.
  function recordar(texto) {
    history.push({ role: 'assistant', content: texto });
  }

  // ── Exponer API pública ──────────────────────
  return { init, send, resetHistory, addBubble, recordar, get busy() { return isLoading; } };

})();

// ── Helpers globales para los HTML ───────────────
function sendMessage() {
  if (ClaveAI.busy) return;
  const input = document.getElementById('chatInput');
  const text = input?.value?.trim();
  if (text) {
    ClaveAI.send(text);
    input.value = '';
    input.style.height = 'auto';
  }
}

function sendQuick(text) {
  ClaveAI.send(text);
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    sendMessage();
  }
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

// Alias de compatibilidad — todas las demos existentes siguen funcionando
const MesaIA = ClaveAI;
