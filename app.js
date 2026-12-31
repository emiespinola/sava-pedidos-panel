const SUPABASE_URL = 'https://msxkucpvnjffzuuvzqnd.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_tZxKF30euHjKEkZqTgtvrA_9P_DvSJD';
const THEME_KEY = 'sava_panel_theme_v1';
const WA_SENT_KEY = 'sava_wa_sent_v1';

const STATUS_ORDER = ['nuevo', 'preparando', 'listo', 'en_camino', 'entregado'];
const STATUS_LABELS = {
  nuevo: 'Nuevo',
  preparando: 'Preparando',
  listo: 'Listo',
  en_camino: 'En camino',
  entregado: 'Entregado'
};

const NEXT_STATUS_LABELS = {
  nuevo: 'Pasar a Preparando',
  preparando: 'Marcar Listo',
  listo: 'Pasar a En camino',
  en_camino: 'Marcar Entregado',
  entregado: 'Entregado ✓'
};

const sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const state = {
  orders: [],
  activeStatus: 'nuevo',
  search: '',
  openIds: new Set(),
  waSent: loadWaSent(),
  pendingWa: null,
  realtimeChannel: null,
  audioCtx: null,
  toastTimer: null
};

const els = {
  loginView: document.getElementById('loginView'),
  loginForm: document.getElementById('loginForm'),
  loginEmail: document.getElementById('loginEmail'),
  loginPassword: document.getElementById('loginPassword'),
  loginError: document.getElementById('loginError'),
  btnLogin: document.getElementById('btnLogin'),
  panelView: document.getElementById('panelView'),
  btnToggleTheme: document.getElementById('btnToggleTheme'),
  themeIcon: document.getElementById('themeIcon'),
  btnRefresh: document.getElementById('btnRefresh'),
  btnLogout: document.getElementById('btnLogout'),
  liveBadge: document.getElementById('liveBadge'),
  ordersMeta: document.getElementById('ordersMeta'),
  searchInput: document.getElementById('searchInput'),
  ordersStack: document.getElementById('ordersStack'),
  dockBtns: document.querySelectorAll('.dock-btn'),
  countNuevo: document.getElementById('countNuevo'),
  countPreparando: document.getElementById('countPreparando'),
  countListo: document.getElementById('countListo'),
  countEnCamino: document.getElementById('countEnCamino'),
  countEntregado: document.getElementById('countEntregado'),
  modalBackdrop: document.getElementById('modalBackdrop'),
  modalWaConfirm: document.getElementById('modalWaConfirm'),
  waModalCopy: document.getElementById('waModalCopy'),
  btnCancelWaResend: document.getElementById('btnCancelWaResend'),
  btnConfirmWaResend: document.getElementById('btnConfirmWaResend'),
  toast: document.getElementById('toast')
};

function loadWaSent() {
  try {
    const obj = JSON.parse(localStorage.getItem(WA_SENT_KEY));
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

function saveWaSent() {
  try {
    localStorage.setItem(WA_SENT_KEY, JSON.stringify(state.waSent));
  } catch {
    // Sin bloqueo si storage está lleno
  }
}

function getWaKey(orderId, status) {
  return `${orderId}:${status}`;
}

function hasSentWaForStatus(orderId, status) {
  return Boolean(state.waSent[getWaKey(orderId, status)]);
}

function markWaSentForStatus(orderId, status) {
  state.waSent[getWaKey(orderId, status)] = Date.now();
  saveWaSent();
}

function showToast(msg) {
  if (!els.toast) return;
  els.toast.textContent = msg;
  els.toast.classList.add('is-open');
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast?.classList.remove('is-open');
  }, 2200);
}

function playNewOrderChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!state.audioCtx) state.audioCtx = new AudioCtx();
    if (state.audioCtx.state === 'suspended') state.audioCtx.resume().catch(() => {});

    const ctx = state.audioCtx;
    const now = ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.linearRampToValueAtTime(0.12, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.3);
    });
  } catch {
    // Sin bloqueo si el navegador restringe audio
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMoney(num) {
  return '$' + Math.round(Number(num) || 0).toLocaleString('es-AR');
}

function formatHour(isoStr) {
  if (!isoStr) return '--:--';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}

function normalizePhoneForWa(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('549')) return digits;
  if (digits.startsWith('54')) return '549' + digits.slice(2);
  if (digits.startsWith('15') && digits.length >= 10) return '54911' + digits.slice(2);
  return '549' + digits;
}

function buildWaStatusMessage(order) {
  const name = order.cliente_nombre || 'cliente';
  const code = order.codigo || '';
  const isShipping = String(order.entrega || '').toLowerCase().includes('envío')
    || String(order.entrega || '').toLowerCase().includes('envio');

  switch (order.estado) {
    case 'nuevo':
      return `¡Hola ${name}! Recibimos tu pedido ${code} en Carnes y Mariscos Sava y en breve lo preparamos.`;
    case 'preparando':
      return `De Carnes y Mariscos Sava: ya empezamos a preparar tu pedido ${code}. Cualquier duda te avisamos por acá.`;
    case 'listo':
      return isShipping
        ? `De Carnes y Mariscos Sava: tu pedido ${code} ya está listo y armado. Enseguida sale para envío.`
        : `De Carnes y Mariscos Sava: tu pedido ${code} ya está listo para retirar por Av. Perón 802, Muñiz.`;
    case 'en_camino':
      return `De Carnes y Mariscos Sava: tu pedido ${code} ya salió en camino hacia tu domicilio.`;
    case 'entregado':
      return `De Carnes y Mariscos Sava: confirmamos la entrega de tu pedido ${code}. ¡Gracias por elegirnos!`;
    default:
      return `Actualización de tu pedido ${code} en Carnes y Mariscos Sava.`;
  }
}

function buildWaUrl(order) {
  const waPhone = normalizePhoneForWa(order?.cliente_telefono);
  if (!waPhone) return '';
  const waMsg = encodeURIComponent(buildWaStatusMessage(order));
  return `https://wa.me/${waPhone}?text=${waMsg}`;
}

function openWaConfirmModal(order) {
  state.pendingWa = order;
  if (els.waModalCopy) {
    const label = STATUS_LABELS[order.estado] || order.estado;
    els.waModalCopy.textContent = `Ya enviaste un aviso de WhatsApp para el pedido ${order.codigo} (${order.cliente_nombre}) en el estado "${label}".`;
  }
  if (els.modalBackdrop) els.modalBackdrop.hidden = false;
  if (els.modalWaConfirm) els.modalWaConfirm.hidden = false;
}

function closeWaConfirmModal() {
  state.pendingWa = null;
  if (els.modalWaConfirm) els.modalWaConfirm.hidden = true;
  if (els.modalBackdrop) els.modalBackdrop.hidden = true;
}

function dispatchWaNotice(order) {
  const url = buildWaUrl(order);
  if (!url) {
    showToast('Sin teléfono válido para WhatsApp');
    return;
  }
  markWaSentForStatus(order.id, order.estado);
  window.open(url, '_blank', 'noopener');
  renderOrders();
  showToast(`Aviso marcado en ${STATUS_LABELS[order.estado] || order.estado}`);
}

function getNextStatus(current) {
  const idx = STATUS_ORDER.indexOf(current);
  if (idx < 0 || idx >= STATUS_ORDER.length - 1) return null;
  return STATUS_ORDER[idx + 1];
}

function getPrevStatus(current) {
  const idx = STATUS_ORDER.indexOf(current);
  if (idx <= 0) return null;
  return STATUS_ORDER[idx - 1];
}

// --- Tema claro / oscuro ---
function applyTheme(theme) {
  const isLight = theme === 'light';
  if (isLight) {
    document.documentElement.setAttribute('data-theme', 'light');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  if (els.themeIcon) els.themeIcon.textContent = isLight ? '🌙' : '☀️';
  localStorage.setItem(THEME_KEY, theme);
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') {
    applyTheme(saved);
    return;
  }
  const prefersLight = window.matchMedia?.('(prefers-color-scheme: light)').matches;
  applyTheme(prefersLight ? 'light' : 'dark');
}

// --- Auth + carga inicial ---
function showLogin(errorMsg = '') {
  if (els.panelView) els.panelView.hidden = true;
  if (els.loginView) els.loginView.hidden = false;
  if (els.loginError) {
    els.loginError.textContent = errorMsg;
    els.loginError.hidden = !errorMsg;
  }
}

function showPanel() {
  if (els.loginView) els.loginView.hidden = true;
  if (els.panelView) els.panelView.hidden = false;
}

async function fetchOrders() {
  const { data, error } = await sbClient
    .from('pedidos')
    .select('*')
    .order('creado_en', { ascending: false })
    .limit(200);

  if (error) {
    console.error(error);
    showToast('Error al cargar pedidos');
    return;
  }
  state.orders = Array.isArray(data) ? data : [];
  updateCounts();
  renderOrders();
}

function subscribeRealtime() {
  if (state.realtimeChannel) {
    sbClient.removeChannel(state.realtimeChannel);
    state.realtimeChannel = null;
  }

  state.realtimeChannel = sbClient
    .channel('pedidos-mostrador-live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pedidos' },
      payload => {
        if (payload.eventType === 'INSERT' && payload.new) {
          const exists = state.orders.some(o => o.id === payload.new.id);
          if (!exists) {
            state.orders.unshift(payload.new);
            playNewOrderChime();
            showToast(`Nuevo pedido: ${payload.new.codigo} · ${payload.new.cliente_nombre}`);
          }
        } else if (payload.eventType === 'UPDATE' && payload.new) {
          state.orders = state.orders.map(o => (o.id === payload.new.id ? payload.new : o));
        } else if (payload.eventType === 'DELETE' && payload.old) {
          state.orders = state.orders.filter(o => o.id !== payload.old.id);
        }
        updateCounts();
        renderOrders();
      }
    )
    .subscribe(status => {
      if (!els.liveBadge) return;
      if (status === 'SUBSCRIBED') {
        els.liveBadge.className = 'live-pill';
        els.liveBadge.textContent = '● En vivo';
      } else {
        els.liveBadge.className = 'live-pill is-offline';
        els.liveBadge.textContent = '● Reconectando...';
      }
    });
}

function updateCounts() {
  const counts = {
    nuevo: 0,
    preparando: 0,
    listo: 0,
    en_camino: 0,
    entregado: 0
  };
  state.orders.forEach(o => {
    if (counts[o.estado] !== undefined) counts[o.estado]++;
  });

  if (els.countNuevo) els.countNuevo.textContent = String(counts.nuevo);
  if (els.countPreparando) els.countPreparando.textContent = String(counts.preparando);
  if (els.countListo) els.countListo.textContent = String(counts.listo);
  if (els.countEnCamino) els.countEnCamino.textContent = String(counts.en_camino);
  if (els.countEntregado) els.countEntregado.textContent = String(counts.entregado);
}

function renderOrderItemsHtml(items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) {
    return '<div class="order-item-row"><span>Sin detalle de ítems</span></div>';
  }

  return list.map(it => {
    const isCombo = it.tipo_venta === 'combo' || String(it.categoria || '').toLowerCase() === 'combos';
    const qtyText = isCombo
      ? `${it.cantidad} combo${it.cantidad > 1 ? 's' : ''}`
      : (it.tipo_venta === 'peso' ? `${it.cantidad} kg` : `${it.cantidad} un`);

    const compsHtml = isCombo && Array.isArray(it.components) && it.components.length
      ? `<div class="order-combo-comps">${it.components.map(c => {
        const u = c.tipo_venta === 'peso' ? `${c.cantidad} kg` : `${c.cantidad} un`;
        const noteC = c.nota_item ? ` (${c.nota_item})` : '';
        return `• ${escapeHtml(u)} ${escapeHtml(c.nombre)}${escapeHtml(noteC)}`;
      }).join('<br>')}</div>`
      : '';

    const noteHtml = it.nota
      ? `<div class="order-item-note">Nota: ${escapeHtml(it.nota)}</div>`
      : '';

    return `
      <div class="order-item-row">
        <span>${escapeHtml(it.nombre)}</span>
        <span class="order-item-qty">${escapeHtml(qtyText)}</span>
      </div>
      ${compsHtml}
      ${noteHtml}
    `;
  }).join('');
}

function renderOrders() {
  if (!els.ordersStack) return;
  const q = state.search.trim().toLowerCase();

  const filtered = state.orders.filter(o => {
    if (o.estado !== state.activeStatus) return false;
    if (!q) return true;
    const hay = `${o.codigo || ''} ${o.cliente_nombre || ''} ${o.cliente_telefono || ''} ${o.club_sava_telefono || ''} ${o.entrega || ''}`.toLowerCase();
    return hay.includes(q);
  });

  if (els.ordersMeta) {
    els.ordersMeta.textContent = `${filtered.length} en ${STATUS_LABELS[state.activeStatus] || state.activeStatus}`;
  }

  if (!filtered.length) {
    els.ordersStack.innerHTML = `<div class="empty-state glass">No hay pedidos en estado <strong>${escapeHtml(STATUS_LABELS[state.activeStatus] || state.activeStatus)}</strong>.</div>`;
    return;
  }

  els.ordersStack.innerHTML = filtered.map(order => {
    const isOpen = state.openIds.has(order.id);
    const nextStatus = getNextStatus(order.estado);
    const prevStatus = getPrevStatus(order.estado);
    const waPhone = normalizePhoneForWa(order.cliente_telefono);
    const waAlreadySent = hasSentWaForStatus(order.id, order.estado);
    const isShipping = String(order.entrega || '').toLowerCase().includes('envío')
      || String(order.entrega || '').toLowerCase().includes('envio');

    const discountHtml = Number(order.descuento) > 0
      ? `<div class="order-summary-line"><span>Descuento</span><span>-${formatMoney(order.descuento)}</span></div>`
      : '';

    const clubPhone = String(order.club_sava_telefono || '').trim();
    const clubBoxHtml = order.club_sava
      ? `<div class="meta-box is-club">
          <span class="meta-label">★ Club Sava — Teléfono del miembro</span>
          <span class="meta-value" data-copy-phone="${escapeHtml(clubPhone || order.cliente_telefono || '')}" style="cursor:pointer;" title="Tocá para copiar">
            ${escapeHtml(clubPhone || order.cliente_telefono || 'No indicado')} 📋
          </span>
        </div>`
      : '';

    return `
      <article class="order-pill-card glass ${isOpen ? 'is-open' : ''}" data-order-id="${escapeHtml(order.id)}">
        <button type="button" class="order-pill-header" data-toggle-order="${escapeHtml(order.id)}" aria-expanded="${isOpen}">
          <div class="order-pill-main">
            <span class="order-client-name">${escapeHtml(order.cliente_nombre)}</span>
            <div class="order-pill-sub">
              <span>${escapeHtml(order.codigo)}</span>
              <span>·</span>
              <span>${escapeHtml(formatHour(order.creado_en))} hs</span>
              <span class="badge badge-${escapeHtml(order.estado)}">${escapeHtml(STATUS_LABELS[order.estado] || order.estado)}</span>
              <span class="badge">${isShipping ? 'Envío' : 'Retiro'}</span>
              ${order.club_sava ? '<span class="badge">★ Club</span>' : ''}
            </div>
          </div>
          <div class="order-pill-right">
            <span class="order-total-chip">${formatMoney(order.total)}</span>
            <span class="order-chevron" aria-hidden="true">›</span>
          </div>
        </button>

        <div class="order-drawer">
          <div class="order-drawer-inner">
            <div class="order-meta-grid">
              <div class="meta-box">
                <span class="meta-label">Pedido / Hora</span>
                <span class="meta-value">${escapeHtml(order.codigo)} · ${escapeHtml(formatHour(order.creado_en))}</span>
              </div>
              <div class="meta-box">
                <span class="meta-label">Teléfono cliente</span>
                <span class="meta-value" data-copy-phone="${escapeHtml(order.cliente_telefono || '')}" style="cursor:pointer;" title="Tocá para copiar">
                  ${escapeHtml(order.cliente_telefono || '-')} 📋
                </span>
              </div>
              <div class="meta-box">
                <span class="meta-label">Entrega</span>
                <span class="meta-value">${escapeHtml(order.entrega || '-')}</span>
              </div>
              <div class="meta-box">
                <span class="meta-label">Pago</span>
                <span class="meta-value">${escapeHtml(order.pago || '-')}</span>
              </div>
              ${clubBoxHtml}
            </div>

            <div class="order-items-box">
              <div class="order-items-title">Detalle del pedido</div>
              ${renderOrderItemsHtml(order.items)}
              <div class="order-summary-line" style="margin-top:4px;">
                <span>Subtotal</span>
                <span>${formatMoney(order.subtotal)}</span>
              </div>
              ${discountHtml}
              <div class="order-summary-line is-total">
                <span>Total estimado</span>
                <span>${formatMoney(order.total)}</span>
              </div>
            </div>

            <div class="order-actions">
              <div class="order-state-row">
                <button
                  type="button"
                  class="btn-secondary"
                  data-set-status-id="${escapeHtml(order.id)}"
                  data-target-status="${escapeHtml(prevStatus || '')}"
                  ${prevStatus ? '' : 'disabled'}
                  title="Regresar a ${escapeHtml(prevStatus ? STATUS_LABELS[prevStatus] : '')}"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  class="btn-primary"
                  data-set-status-id="${escapeHtml(order.id)}"
                  data-target-status="${escapeHtml(nextStatus || '')}"
                  ${nextStatus ? '' : 'disabled'}
                >
                  ${escapeHtml(NEXT_STATUS_LABELS[order.estado] || 'Entregado ✓')}
                </button>
              </div>
              <button
                type="button"
                class="btn-wa ${waAlreadySent ? 'is-sent' : ''}"
                data-wa-order-id="${escapeHtml(order.id)}"
                ${waPhone ? '' : 'disabled'}
              >
                ${waAlreadySent ? '✓ Avisado por WhatsApp (reenviar)' : 'Avisar WhatsApp'}
              </button>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

async function updateOrderStatus(orderId, targetStatus) {
  if (!targetStatus) return;

  const { error } = await sbClient
    .from('pedidos')
    .update({ estado: targetStatus })
    .eq('id', orderId);

  if (error) {
    console.error(error);
    showToast('No se pudo actualizar el estado');
    renderOrders();
    return;
  }

  state.orders = state.orders.map(o => (o.id === orderId ? { ...o, estado: targetStatus } : o));
  updateCounts();
  renderOrders();
  showToast(`Pedido movido a ${STATUS_LABELS[targetStatus]}`);
}

// --- Gestos de deslizar / abrir píldoras ---
let swipeStartX = 0;
let swipeStartY = 0;
let swipeOrderId = null;

els.ordersStack?.addEventListener('touchstart', e => {
  const card = e.target.closest('.order-pill-card');
  if (!card) return;
  swipeOrderId = card.dataset.orderId;
  swipeStartX = e.touches[0].clientX;
  swipeStartY = e.touches[0].clientY;
}, { passive: true });

els.ordersStack?.addEventListener('touchend', e => {
  if (!swipeOrderId) return;
  const dx = e.changedTouches[0].clientX - swipeStartX;
  const dy = Math.abs(e.changedTouches[0].clientY - swipeStartY);
  if (Math.abs(dx) > 65 && dy < 40) {
    if (dx > 0) state.openIds.add(swipeOrderId);
    else state.openIds.delete(swipeOrderId);
    renderOrders();
  }
  swipeOrderId = null;
}, { passive: true });

els.ordersStack?.addEventListener('click', e => {
  const copyEl = e.target.closest('[data-copy-phone]');
  if (copyEl) {
    const phone = copyEl.dataset.copyPhone || '';
    if (phone && navigator.clipboard) {
      navigator.clipboard.writeText(phone).then(() => showToast('Teléfono copiado')).catch(() => {});
    }
    return;
  }

  const waBtn = e.target.closest('[data-wa-order-id]');
  if (waBtn) {
    const order = state.orders.find(o => o.id === waBtn.dataset.waOrderId);
    if (!order) return;
    if (hasSentWaForStatus(order.id, order.estado)) {
      openWaConfirmModal(order);
    } else {
      dispatchWaNotice(order);
    }
    return;
  }

  const statusBtn = e.target.closest('[data-set-status-id]');
  if (statusBtn) {
    statusBtn.disabled = true;
    updateOrderStatus(statusBtn.dataset.setStatusId, statusBtn.dataset.targetStatus);
    return;
  }

  const toggleBtn = e.target.closest('[data-toggle-order]');
  if (toggleBtn) {
    const id = toggleBtn.dataset.toggleOrder;
    if (state.openIds.has(id)) state.openIds.delete(id);
    else state.openIds.add(id);
    renderOrders();
  }
});

// --- Eventos modal aviso duplicado ---
els.btnCancelWaResend?.addEventListener('click', closeWaConfirmModal);
els.modalBackdrop?.addEventListener('click', closeWaConfirmModal);
els.btnConfirmWaResend?.addEventListener('click', () => {
  const order = state.pendingWa;
  closeWaConfirmModal();
  if (order) dispatchWaNotice(order);
});

// --- Eventos de interfaz ---
els.dockBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    state.activeStatus = btn.dataset.status;
    els.dockBtns.forEach(b => b.classList.toggle('is-active', b === btn));
    renderOrders();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
});

els.searchInput?.addEventListener('input', e => {
  state.search = e.target.value;
  renderOrders();
});

els.btnToggleTheme?.addEventListener('click', () => {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  applyTheme(isLight ? 'dark' : 'light');
});

els.btnRefresh?.addEventListener('click', async () => {
  showToast('Actualizando...');
  await fetchOrders();
  showToast('Pedidos al día');
});

els.btnLogout?.addEventListener('click', async () => {
  if (state.realtimeChannel) {
    sbClient.removeChannel(state.realtimeChannel);
    state.realtimeChannel = null;
  }
  await sbClient.auth.signOut();
  state.orders = [];
  showLogin();
});

els.loginForm?.addEventListener('submit', async e => {
  e.preventDefault();
  if (els.loginError) els.loginError.hidden = true;
  if (els.btnLogin) {
    els.btnLogin.disabled = true;
    els.btnLogin.textContent = 'Ingresando...';
  }

  const email = (els.loginEmail?.value || '').trim();
  const password = els.loginPassword?.value || '';

  const { error } = await sbClient.auth.signInWithPassword({ email, password });

  if (els.btnLogin) {
    els.btnLogin.disabled = false;
    els.btnLogin.textContent = 'Entrar al tablero';
  }

  if (error) {
    showLogin('Correo o contraseña incorrectos.');
    return;
  }

  showPanel();
  await fetchOrders();
  subscribeRealtime();
});

// --- Arranque ---
(async function init() {
  initTheme();
  const { data } = await sbClient.auth.getSession();
  if (data?.session) {
    showPanel();
    await fetchOrders();
    subscribeRealtime();
  } else {
    showLogin();
  }
})();
