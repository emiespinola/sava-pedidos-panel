const SUPABASE_URL = 'https://msxkucpvnjffzuuvzqnd.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_tZxKF30euHjKEkZqTgtvrA_9P_DvSJD';
const THEME_KEY = 'sava_panel_theme_v1';
const TELEMETRY_KEY = 'sava_panel_telemetry_v1';

const STORE_INFO = {
  name: 'Carnes y Mariscos Sava',
  address: 'Av. Perón 802, Muñiz',
  phone: '11 3658-0502',
  instagram: '@carnessavaok'
};

const SUPPORT_WA_PHONE = '5491136580502';

const STATUS_ORDER = ['nuevo', 'preparando', 'listo', 'en_camino', 'entregado'];
const ALL_STATUSES = [...STATUS_ORDER, 'cancelado'];

const STATUS_LABELS = {
  nuevo: 'Nuevo',
  preparando: 'Preparando',
  listo: 'Listo',
  en_camino: 'En camino',
  entregado: 'Entregado',
  cancelado: 'Cancelado'
};

const NOTICE_COLUMN_BY_STATUS = {
  nuevo: 'aviso_nuevo',
  preparando: 'aviso_preparando',
  listo: 'aviso_listo',
  en_camino: 'aviso_en_camino',
  entregado: 'aviso_entregado',
  cancelado: 'aviso_cancelado'
};

const NEXT_STATUS_LABELS = {
  nuevo: 'Pasar a Preparando',
  preparando: 'Marcar Listo',
  listo: 'Pasar a En camino',
  en_camino: 'Marcar Entregado',
  entregado: 'Entregado ✓',
  cancelado: 'Cancelado'
};

const DEFAULT_CONFIG = {
  id: 'default',
  alias: 'carnessava.mp',
  cbu: '',
  titular: 'Carnes y Mariscos Sava',
  banco: 'Mercado Pago',
  nota_ajuste: 'por pesaje exacto de balanza o disponibilidad de stock',
  wa_saludo: '¡Hola {cliente}!',
  wa_mensaje_default: 'De Carnes y Mariscos Sava: actualización de tu pedido {codigo} (estado: {estado}).'
};

const sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const state = {
  orders: [],
  config: { ...DEFAULT_CONFIG },
  activeStatus: 'nuevo',
  viewMode: 'orders', // 'orders' | 'analytics'
  analyticsRange: 'day', // 'day' | 'week' | 'month' | 'date'
  analyticsDate: todayIsoDate(),
  summaryMode: false,
  search: '',
  openIds: new Set(),
  openPrintMenuId: null,
  requestPaymentByOrder: new Set(),
  totalDraftByOrder: {},
  pendingWa: null,
  pendingCancelOrderId: null,
  telemetry: loadTelemetry(),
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
  btnRefresh: document.getElementById('btnRefresh'),
  btnMenuToggle: document.getElementById('btnMenuToggle'),
  headerMenu: document.getElementById('headerMenu'),
  btnNavAnalytics: document.getElementById('btnNavAnalytics'),
  btnNavPayments: document.getElementById('btnNavPayments'),
  btnNavWaConfig: document.getElementById('btnNavWaConfig'),
  btnToggleTheme: document.getElementById('btnToggleTheme'),
  themeLabel: document.getElementById('themeLabel'),
  btnLogout: document.getElementById('btnLogout'),
  liveBadge: document.getElementById('liveBadge'),
  ordersMeta: document.getElementById('ordersMeta'),
  btnSummaryView: document.getElementById('btnSummaryView'),
  btnPrintSummary: document.getElementById('btnPrintSummary'),
  ordersToolbar: document.getElementById('ordersToolbar'),
  searchInput: document.getElementById('searchInput'),
  ordersStack: document.getElementById('ordersStack'),
  analyticsView: document.getElementById('analyticsView'),
  dockBtns: document.querySelectorAll('.dock-btn'),
  countNuevo: document.getElementById('countNuevo'),
  countPreparando: document.getElementById('countPreparando'),
  countListo: document.getElementById('countListo'),
  countEnCamino: document.getElementById('countEnCamino'),
  countEntregado: document.getElementById('countEntregado'),
  countCancelado: document.getElementById('countCancelado'),
  modalBackdrop: document.getElementById('modalBackdrop'),
  modalWaCompose: document.getElementById('modalWaCompose'),
  waComposeTitle: document.getElementById('waComposeTitle'),
  waComposeMeta: document.getElementById('waComposeMeta'),
  waComposeWarning: document.getElementById('waComposeWarning'),
  waComposeText: document.getElementById('waComposeText'),
  btnCancelWaCompose: document.getElementById('btnCancelWaCompose'),
  btnSubmitWaCompose: document.getElementById('btnSubmitWaCompose'),
  modalCancelOrder: document.getElementById('modalCancelOrder'),
  cancelModalCopy: document.getElementById('cancelModalCopy'),
  cancelReasonInput: document.getElementById('cancelReasonInput'),
  cancelNotifyWaCheckbox: document.getElementById('cancelNotifyWaCheckbox'),
  btnCancelOrderModal: document.getElementById('btnCancelOrderModal'),
  modalPaymentSettings: document.getElementById('modalPaymentSettings'),
  payAlias: document.getElementById('payAlias'),
  payCbu: document.getElementById('payCbu'),
  payHolder: document.getElementById('payHolder'),
  payBank: document.getElementById('payBank'),
  payAdjustmentNote: document.getElementById('payAdjustmentNote'),
  btnCancelPayment: document.getElementById('btnCancelPayment'),
  modalWaSettings: document.getElementById('modalWaSettings'),
  waGreetingInput: document.getElementById('waGreetingInput'),
  waDefaultMsgInput: document.getElementById('waDefaultMsgInput'),
  btnCancelWaSettings: document.getElementById('btnCancelWaSettings'),
  printArea: document.getElementById('printArea'),
  toast: document.getElementById('toast')
};

// --- Configuración compartida en Supabase (tabla configuracion) ---
async function fetchConfig() {
  const { data, error } = await sbClient
    .from('configuracion')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  if (error) {
    console.error('Error al cargar configuracion:', error);
    return;
  }
  if (data) {
    state.config = { ...DEFAULT_CONFIG, ...data };
  }
}

async function saveConfigPatch(patch, successMsg = 'Configuración guardada') {
  const next = { ...state.config, ...patch, id: 'default' };
  const { error } = await sbClient
    .from('configuracion')
    .upsert(next, { onConflict: 'id' });

  if (error) {
    console.error(error);
    showToast('No se pudo guardar en Supabase');
    return false;
  }

  state.config = next;
  showToast(successMsg);
  return true;
}

function closeAllModals() {
  if (els.modalWaCompose) els.modalWaCompose.hidden = true;
  if (els.modalCancelOrder) els.modalCancelOrder.hidden = true;
  if (els.modalPaymentSettings) els.modalPaymentSettings.hidden = true;
  if (els.modalWaSettings) els.modalWaSettings.hidden = true;
  if (els.modalBackdrop) els.modalBackdrop.hidden = true;
  state.pendingWa = null;
  state.pendingCancelOrderId = null;
}

function openPaymentModal() {
  closeAllModals();
  if (els.payAlias) els.payAlias.value = state.config.alias || '';
  if (els.payCbu) els.payCbu.value = state.config.cbu || '';
  if (els.payHolder) els.payHolder.value = state.config.titular || '';
  if (els.payBank) els.payBank.value = state.config.banco || '';
  if (els.payAdjustmentNote) els.payAdjustmentNote.value = state.config.nota_ajuste || '';
  if (els.modalBackdrop) els.modalBackdrop.hidden = false;
  if (els.modalPaymentSettings) els.modalPaymentSettings.hidden = false;
}

function openWaSettingsModal() {
  closeAllModals();
  if (els.waGreetingInput) els.waGreetingInput.value = state.config.wa_saludo || DEFAULT_CONFIG.wa_saludo;
  if (els.waDefaultMsgInput) els.waDefaultMsgInput.value = state.config.wa_mensaje_default || DEFAULT_CONFIG.wa_mensaje_default;
  if (els.modalBackdrop) els.modalBackdrop.hidden = false;
  if (els.modalWaSettings) els.modalWaSettings.hidden = false;
}

// --- Telemetría local ---
function loadTelemetry() {
  try {
    const raw = JSON.parse(localStorage.getItem(TELEMETRY_KEY));
    if (raw && typeof raw === 'object') {
      return {
        firstNoticeMs: raw.firstNoticeMs || {},
        stageTimestamps: raw.stageTimestamps || {},
        rollbacks: Array.isArray(raw.rollbacks) ? raw.rollbacks : []
      };
    }
  } catch {
    // Ignorar
  }
  return { firstNoticeMs: {}, stageTimestamps: {}, rollbacks: [] };
}

function saveTelemetry() {
  try {
    localStorage.setItem(TELEMETRY_KEY, JSON.stringify(state.telemetry));
  } catch {
    // Sin bloqueo
  }
}

function recordFirstNotice(order) {
  if (!order?.id || state.telemetry.firstNoticeMs[order.id]) return;
  const created = new Date(order.creado_en || Date.now()).getTime();
  const elapsed = Math.max(0, Date.now() - (Number.isNaN(created) ? Date.now() : created));
  state.telemetry.firstNoticeMs[order.id] = elapsed;
  saveTelemetry();
}

function recordStageTransition(order, prevStatus, nextStatus) {
  if (!order?.id) return;
  const now = Date.now();
  const map = state.telemetry.stageTimestamps[order.id] || {};
  if (!map.nuevo) {
    const created = new Date(order.creado_en || now).getTime();
    map.nuevo = Number.isNaN(created) ? now : created;
  }
  map[nextStatus] = now;
  state.telemetry.stageTimestamps[order.id] = map;

  const prevIdx = STATUS_ORDER.indexOf(prevStatus);
  const nextIdx = STATUS_ORDER.indexOf(nextStatus);
  if (prevIdx >= 0 && nextIdx >= 0 && nextIdx < prevIdx) {
    state.telemetry.rollbacks.push({
      id: order.id,
      codigo: order.codigo,
      cliente: order.cliente_nombre,
      from: prevStatus,
      to: nextStatus,
      at: now
    });
  }
  saveTelemetry();
}

function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return 'Sin datos';
  const totalMin = Math.round(ms / 60000);
  if (totalMin < 1) return '< 1 min';
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${m}m`;
}

// --- Filtrado por rango/fecha para análisis ---
function filterOrdersByRange(orders, range, anchorDateStr) {
  const anchor = anchorDateStr ? new Date(`${anchorDateStr}T12:00:00`) : new Date();
  if (Number.isNaN(anchor.getTime())) return orders;

  return orders.filter(o => {
    const d = new Date(o.creado_en || 0);
    if (Number.isNaN(d.getTime())) return false;

    if (range === 'day' || range === 'date') {
      return (
        d.getFullYear() === anchor.getFullYear() &&
        d.getMonth() === anchor.getMonth() &&
        d.getDate() === anchor.getDate()
      );
    }

    if (range === 'week') {
      const start = new Date(anchor);
      const day = (start.getDay() + 6) % 7;
      start.setDate(start.getDate() - day);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 7);
      return d >= start && d < end;
    }

    if (range === 'month') {
      return d.getFullYear() === anchor.getFullYear() && d.getMonth() === anchor.getMonth();
    }

    return true;
  });
}

// --- Funciones de análisis e-commerce (venta = estado entregado) ---
function analyzeSales(allOrders) {
  const delivered = allOrders.filter(o => o.estado === 'entregado');
  const cancelled = allOrders.filter(o => o.estado === 'cancelado');
  const active = allOrders.filter(o => !['entregado', 'cancelado'].includes(o.estado));

  const totalOrders = allOrders.length;
  const completedCount = delivered.length;
  const cancelledCount = cancelled.length;
  const activeCount = active.length;

  const totalRevenue = delivered.reduce((acc, o) => acc + (Number(o.total) || 0), 0);
  const totalDiscount = delivered.reduce((acc, o) => acc + (Number(o.descuento) || 0), 0);
  const grossBeforeDiscount = totalRevenue + totalDiscount;
  const avgTicket = completedCount ? totalRevenue / completedCount : 0;
  const clubOrders = delivered.filter(o => Boolean(o.club_sava)).length;

  const conversionRate = totalOrders ? (completedCount / totalOrders) * 100 : 0;
  const cancellationRate = totalOrders ? (cancelledCount / totalOrders) * 100 : 0;
  const lostRevenue = cancelled.reduce((acc, o) => acc + (Number(o.total) || 0), 0);

  const customerMap = {};
  delivered.forEach(o => {
    const key = normalizePhoneForWa(o.cliente_telefono) || String(o.cliente_nombre || '').trim().toLowerCase() || o.id;
    customerMap[key] = (customerMap[key] || 0) + 1;
  });
  const uniqueCustomers = Object.keys(customerMap).length;
  const repeatCustomers = Object.values(customerMap).filter(c => c > 1).length;
  const repeatRate = uniqueCustomers ? (repeatCustomers / uniqueCustomers) * 100 : 0;
  const avgRevenuePerCustomer = uniqueCustomers ? totalRevenue / uniqueCustomers : 0;

  let shippingCount = 0;
  let shippingRevenue = 0;
  let pickupCount = 0;
  let pickupRevenue = 0;
  delivered.forEach(o => {
    const isShip = String(o.entrega || '').toLowerCase().includes('envío')
      || String(o.entrega || '').toLowerCase().includes('envio');
    if (isShip) {
      shippingCount++;
      shippingRevenue += Number(o.total) || 0;
    } else {
      pickupCount++;
      pickupRevenue += Number(o.total) || 0;
    }
  });

  const productMap = {};
  delivered.forEach(o => {
    const list = Array.isArray(o.items) ? o.items : [];
    list.forEach(it => {
      const name = String(it.nombre || 'Sin nombre').trim();
      const qty = Number(it.cantidad) || 0;
      if (!productMap[name]) productMap[name] = { qty: 0, orders: 0 };
      productMap[name].qty += qty;
      productMap[name].orders += 1;
    });
  });
  const topProducts = Object.entries(productMap)
    .map(([name, info]) => ({ name, ...info }))
    .sort((a, b) => b.orders - a.orders || b.qty - a.qty)
    .slice(0, 5);

  return {
    totalOrders,
    completedCount,
    cancelledCount,
    activeCount,
    totalRevenue,
    totalDiscount,
    grossBeforeDiscount,
    avgTicket,
    clubOrders,
    conversionRate,
    cancellationRate,
    lostRevenue,
    uniqueCustomers,
    repeatCustomers,
    repeatRate,
    avgRevenuePerCustomer,
    shippingCount,
    shippingRevenue,
    pickupCount,
    pickupRevenue,
    topProducts
  };
}

function analyzeStatusDistribution(orders) {
  const counts = {
    nuevo: 0,
    preparando: 0,
    listo: 0,
    en_camino: 0,
    entregado: 0,
    cancelado: 0
  };
  orders.forEach(o => {
    if (counts[o.estado] !== undefined) counts[o.estado]++;
  });
  const active = counts.nuevo + counts.preparando + counts.listo + counts.en_camino;
  return { counts, active };
}

function analyzeExecutionTimes(orders, telemetry) {
  const firstNoticeVals = [];
  const prepVals = [];
  const readyVals = [];
  const deliveryVals = [];

  orders.forEach(o => {
    const notice = telemetry.firstNoticeMs?.[o.id];
    if (typeof notice === 'number') firstNoticeVals.push(notice);

    const st = telemetry.stageTimestamps?.[o.id];
    if (!st) return;
    const base = st.nuevo || new Date(o.creado_en || 0).getTime();
    if (!base) return;
    if (st.preparando) prepVals.push(Math.max(0, st.preparando - base));
    if (st.listo && st.preparando) readyVals.push(Math.max(0, st.listo - st.preparando));
    if (st.entregado) deliveryVals.push(Math.max(0, st.entregado - base));
  });

  const avg = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  return {
    avgFirstNotice: avg(firstNoticeVals),
    avgToPrep: avg(prepVals),
    avgPrepToReady: avg(readyVals),
    avgTotalDelivery: avg(deliveryVals)
  };
}

function analyzeRollbacks(orders, telemetry) {
  const ids = new Set(orders.map(o => o.id));
  const list = (Array.isArray(telemetry.rollbacks) ? telemetry.rollbacks : []).filter(r => ids.has(r.id));
  const rate = orders.length ? (list.length / orders.length) * 100 : 0;
  return { count: list.length, rate };
}

function analyzePaymentMethods(deliveredOrders) {
  const map = {};
  deliveredOrders.forEach(o => {
    const key = (o.pago || 'Sin especificar').trim();
    if (!map[key]) map[key] = { count: 0, total: 0 };
    map[key].count++;
    map[key].total += Number(o.total) || 0;
  });
  return Object.entries(map)
    .map(([method, data]) => ({ method, ...data }))
    .sort((a, b) => b.total - a.total);
}

function buildSmartSummaries(sales, statusDist, execTimes, rollbacks, payments, rangeLabel) {
  if (sales.totalOrders === 0) {
    return [`No hay pedidos registrados para el período (${rangeLabel}).`];
  }
  const out = [
    `Ventas confirmadas (${rangeLabel}): ${sales.completedCount} pedido(s) entregado(s) por ${formatMoney(sales.totalRevenue)} (ticket promedio ${formatMoney(sales.avgTicket)}).`,
    `Embudo: conversión del ${sales.conversionRate.toFixed(1)}% (${sales.activeCount} en curso, ${sales.cancelledCount} cancelado(s) por ${formatMoney(sales.lostRevenue)}).`,
    `Clientes: ${sales.uniqueCustomers} único(s) · recompra del ${sales.repeatRate.toFixed(1)}% · Club Sava: ${sales.clubOrders} venta(s).`,
    execTimes.avgFirstNotice !== null || execTimes.avgTotalDelivery !== null
      ? `Tiempos: primer aviso en ${formatDuration(execTimes.avgFirstNotice)} y entrega total en ${formatDuration(execTimes.avgTotalDelivery)}.`
      : 'Tiempos: se completan automáticamente al operar cambios de estado y avisos en el panel.',
    rollbacks.count > 0
      ? `Retrocesos: ${rollbacks.count} vuelta(s) atrás (${rollbacks.rate.toFixed(1)}%).`
      : 'Retrocesos: 0 pedidos retrocedieron de estado.'
  ];
  if (payments.length) {
    out.push(`Cobros en ventas entregadas: lidera ${payments[0].method} con ${payments[0].count} venta(s) (${formatMoney(payments[0].total)}).`);
  }
  return out;
}

// --- Utilidades ---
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
    // Sin bloqueo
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

function isTransferOrder(order) {
  const p = String(order?.pago || '').toLowerCase();
  return p.includes('transfer');
}

function hasAmountAdjustment(order) {
  if (order?.monto_ajustado === false) return false;
  if (order?.monto_ajustado === true) return true;
  if (order?.total_original === null || order?.total_original === undefined) return false;
  const original = Number(order.total_original) || 0;
  const current = Number(order?.total) || 0;
  return Math.abs(current - original) >= 1;
}

function isNotifiedInStatus(order, status) {
  const col = NOTICE_COLUMN_BY_STATUS[status || order?.estado];
  if (!col) return false;
  return Boolean(order?.[col]);
}

function interpolateTemplate(tpl, order, statusOverride = null) {
  const statusKey = statusOverride || order?.estado || 'nuevo';
  const vars = {
    cliente: order?.cliente_nombre || 'cliente',
    codigo: order?.codigo || '',
    estado: STATUS_LABELS[statusKey] || statusKey,
    total: formatMoney(order?.total)
  };
  return String(tpl || '').replace(/\{(cliente|codigo|estado|total)\}/g, (_, k) => vars[k]);
}

function buildWaStatusMessage(order, requestPayment = false, statusOverride = null) {
  const status = statusOverride || order.estado;
  const name = order.cliente_nombre || 'cliente';
  const code = order.codigo || '';
  const isShipping = String(order.entrega || '').toLowerCase().includes('envío')
    || String(order.entrega || '').toLowerCase().includes('envio');
  const greeting = interpolateTemplate(state.config.wa_saludo || DEFAULT_CONFIG.wa_saludo, order, status);
  const adjustReason = state.config.nota_ajuste || DEFAULT_CONFIG.nota_ajuste;

  switch (status) {
    case 'nuevo':
      return `${greeting} Recibimos tu pedido ${code} en Carnes y Mariscos Sava y ya empezamos a prepararlo. Cualquier duda te avisamos por acá.`;
    case 'preparando':
      return `${greeting} Ya estamos preparando tu pedido ${code} en Carnes y Mariscos Sava. Cualquier duda te avisamos por acá.`;
    case 'listo': {
      const lines = [
        isShipping
          ? `${greeting} Tu pedido ${code} ya está listo y armado. Enseguida sale para envío.`
          : `${greeting} Tu pedido ${code} ya está listo para retirar por ${STORE_INFO.address}.`
      ];

      if (hasAmountAdjustment(order)) {
        const original = Number(order.total_original ?? order.total) || 0;
        lines.push('');
        lines.push(`Nota: el monto se actualizó de ${formatMoney(original)} a ${formatMoney(order.total)} ${adjustReason}.`);
      }

      if (requestPayment && isTransferOrder(order)) {
        lines.push('');
        lines.push(`Total a transferir: ${formatMoney(order.total)}`);
        lines.push(`Alias: ${state.config.alias || '-'}`);
        if (state.config.cbu) lines.push(`CBU/CVU: ${state.config.cbu}`);
        if (state.config.titular) lines.push(`Titular: ${state.config.titular}`);
        if (state.config.banco) lines.push(`Banco: ${state.config.banco}`);
        lines.push('Por favor compartinos el comprobante por acá.');
      }
      return lines.join('\n');
    }
    case 'en_camino':
      return isShipping
        ? `${greeting} Tu pedido ${code} ya salió en camino hacia tu domicilio.`
        : `${greeting} ¡Te estamos esperando! Tu pedido ${code} sigue listo para retirar por ${STORE_INFO.address}.`;
    case 'entregado':
      return `${greeting} Confirmamos la entrega de tu pedido ${code}. ¡Gracias por elegir ${STORE_INFO.name}!`;
    case 'cancelado': {
      const motivo = String(order.motivo_cancelacion || '').trim();
      const extra = motivo ? ` Motivo: ${motivo}.` : '';
      return `${greeting} Te informamos que tu pedido ${code} fue cancelado.${extra} Si necesitás ayuda o querés volver a pedir, escribinos por acá.`;
    }
    default: {
      const body = interpolateTemplate(state.config.wa_mensaje_default || DEFAULT_CONFIG.wa_mensaje_default, order, status);
      return `${greeting} ${body}`.trim();
    }
  }
}

function buildWaUrlWithText(order, messageText) {
  const waPhone = normalizePhoneForWa(order?.cliente_telefono);
  if (!waPhone) return '';
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(messageText)}`;
}

function openWaComposeModal(order, { requestPayment = false, advanceToPreparing = false, statusOverride = null } = {}) {
  const waPhone = normalizePhoneForWa(order?.cliente_telefono);
  if (!waPhone) {
    showToast('Sin teléfono válido para WhatsApp');
    return;
  }

  closeAllModals();
  const targetStatus = statusOverride || order.estado;
  const alreadySent = isNotifiedInStatus(order, targetStatus);

  state.pendingWa = {
    order,
    requestPayment,
    advanceToPreparing,
    statusForNotice: targetStatus
  };

  if (els.waComposeTitle) {
    els.waComposeTitle.textContent = advanceToPreparing
      ? 'Avisar y pasar a Preparando'
      : (alreadySent ? 'Reenviar aviso por WhatsApp' : 'Aviso por WhatsApp');
  }
  if (els.waComposeMeta) {
    els.waComposeMeta.textContent = `${order.codigo} · ${order.cliente_nombre} · Estado: ${STATUS_LABELS[targetStatus] || targetStatus}`;
  }
  if (els.waComposeWarning) {
    if (alreadySent) {
      els.waComposeWarning.hidden = false;
      els.waComposeWarning.textContent = `Ya se envió un aviso en el estado "${STATUS_LABELS[targetStatus] || targetStatus}". Evitá repetir mensajes salvo que necesites reenviar o aclarar algo.`;
    } else if (advanceToPreparing) {
      els.waComposeWarning.hidden = false;
      els.waComposeWarning.textContent = 'Al enviar este aviso, el pedido avanzará automáticamente a Preparando y quedará marcado como avisado.';
    } else {
      els.waComposeWarning.hidden = true;
    }
  }
  if (els.waComposeText) {
    els.waComposeText.value = buildWaStatusMessage(order, requestPayment, targetStatus);
  }
  if (els.btnSubmitWaCompose) {
    els.btnSubmitWaCompose.textContent = advanceToPreparing
      ? 'Enviar y pasar a Preparando'
      : (alreadySent ? 'Reenviar WhatsApp' : 'Enviar WhatsApp');
  }

  if (els.modalBackdrop) els.modalBackdrop.hidden = false;
  if (els.modalWaCompose) els.modalWaCompose.hidden = false;
}

async function dispatchWaNotice(order, messageText, { advanceToPreparing = false, statusForNotice = null } = {}) {
  const url = buildWaUrlWithText(order, messageText);
  if (!url) {
    showToast('Sin teléfono válido para WhatsApp');
    return;
  }

  const noticeStatus = statusForNotice || order.estado;
  const noticeCol = NOTICE_COLUMN_BY_STATUS[noticeStatus];
  const patch = {};
  if (noticeCol) patch[noticeCol] = true;
  if (advanceToPreparing && order.estado === 'nuevo') {
    patch.estado = 'preparando';
  }

  recordFirstNotice(order);
  window.open(url, '_blank', 'noopener');

  const { error } = await sbClient
    .from('pedidos')
    .update(patch)
    .eq('id', order.id);

  if (error) {
    console.error(error);
    showToast('No se pudo actualizar el aviso en Supabase');
    return;
  }

  if (advanceToPreparing && order.estado === 'nuevo') {
    recordStageTransition(order, 'nuevo', 'preparando');
  }

  state.orders = state.orders.map(o => (o.id === order.id ? { ...o, ...patch } : o));
  updateCounts();
  renderActiveView();
  showToast(
    advanceToPreparing && order.estado === 'nuevo'
      ? 'Aviso enviado · movido a Preparando'
      : `Aviso guardado en ${STATUS_LABELS[noticeStatus] || noticeStatus}`
  );
}

function openCancelOrderModal(order) {
  closeAllModals();
  state.pendingCancelOrderId = order.id;
  if (els.cancelModalCopy) {
    els.cancelModalCopy.textContent = `Vas a cancelar el pedido ${order.codigo} de ${order.cliente_nombre} (${formatMoney(order.total)}).`;
  }
  if (els.cancelReasonInput) els.cancelReasonInput.value = order.motivo_cancelacion || '';
  if (els.cancelNotifyWaCheckbox) els.cancelNotifyWaCheckbox.checked = true;
  if (els.modalBackdrop) els.modalBackdrop.hidden = false;
  if (els.modalCancelOrder) els.modalCancelOrder.hidden = false;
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

// --- Impresión de tickets ---
function buildSupportWaUrl(order) {
  const lines = [
    `Hola ${STORE_INFO.name}, tuve un problema con mi pedido:`,
    `Código: ${order.codigo || '-'}`,
    `Cliente: ${order.cliente_nombre || '-'}`,
    `Entrega: ${order.entrega || '-'}`,
    `Pago: ${order.pago || '-'}`,
    `Total: ${formatMoney(order.total)}`,
    'Comentario: '
  ];
  return `https://wa.me/${SUPPORT_WA_PHONE}?text=${encodeURIComponent(lines.join('\n'))}`;
}

function renderCustomerQrBlock(order) {
  const waUrl = buildSupportWaUrl(order);
  return `
    <div class="print-divider"></div>
    <div class="print-qr-box">
      <div class="print-qr-copy">¿Tuviste algún problema con tu pedido? Escaneá acá y contactanos.</div>
      <div class="print-qr-code" data-qr-url="${escapeHtml(waUrl)}"></div>
    </div>
  `;
}

function renderPrintItemsHtml(items, includeQty = true) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return '<div class="print-item">Sin detalle de ítems</div>';

  return list.map(it => {
    const isCombo = it.tipo_venta === 'combo' || String(it.categoria || '').toLowerCase() === 'combos';
    const qtyNum = Number(it.cantidad) || 0;
    const qtyText = isCombo
      ? `${qtyNum} combo${qtyNum > 1 ? 's' : ''}`
      : (it.tipo_venta === 'peso' ? `${qtyNum} kg` : `${qtyNum} un`);

    const compsHtml = isCombo && Array.isArray(it.components) && it.components.length
      ? `<div class="print-sub">${it.components.map(c => {
        const u = c.tipo_venta === 'peso' ? `${c.cantidad} kg` : `${c.cantidad} un`;
        const noteC = c.nota_item ? ` (${c.nota_item})` : '';
        return `• ${escapeHtml(u)} ${escapeHtml(c.nombre)}${escapeHtml(noteC)}`;
      }).join('<br>')}</div>`
      : '';

    const noteHtml = it.nota ? `<div class="print-sub">Nota: ${escapeHtml(it.nota)}</div>` : '';

    return `
      <div class="print-item">
        <div class="print-item-main">
          <span>${escapeHtml(it.nombre)}</span>
          ${includeQty ? `<span>${escapeHtml(qtyText)}</span>` : ''}
        </div>
        ${compsHtml}
        ${noteHtml}
      </div>
    `;
  }).join('');
}

function triggerPrintHtml(html) {
  if (!els.printArea) return;
  els.printArea.innerHTML = html;
  els.printArea.setAttribute('aria-hidden', 'false');

  const qrTargets = els.printArea.querySelectorAll('[data-qr-url]');
  qrTargets.forEach(el => {
    const url = el.getAttribute('data-qr-url');
    el.innerHTML = '';
    if (url && typeof window.QRCode === 'function') {
      new window.QRCode(el, {
        text: url,
        width: 116,
        height: 116,
        correctLevel: window.QRCode.CorrectLevel.M
      });
    }
  });

  const cleanup = () => {
    if (els.printArea) {
      els.printArea.innerHTML = '';
      els.printArea.setAttribute('aria-hidden', 'true');
    }
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);

  requestAnimationFrame(() => {
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 120);
  });
}

function printOrderTicket(order, type) {
  if (!order) return;
  const hour = formatHour(order.creado_en);
  const delivery = order.entrega || '-';
  const payment = order.pago || '-';

  if (type === 'internal') {
    const html = `
      <div class="print-ticket">
        <div class="print-meta">TICKET INTERNO · ${escapeHtml(STATUS_LABELS[order.estado] || order.estado)}</div>
        <div class="print-code-big">${escapeHtml(order.codigo || '-')}</div>
        <div class="print-meta">Hora: ${escapeHtml(hour)} hs · ${escapeHtml(delivery)}</div>
        <div class="print-client-big">${escapeHtml(order.cliente_nombre || 'Cliente')}</div>
        <div class="print-divider"></div>
        ${renderPrintItemsHtml(order.items, true)}
        <div class="print-divider"></div>
        <div class="print-footer">PREPARACIÓN MOSTRADOR</div>
      </div>
    `;
    triggerPrintHtml(html);
    return;
  }

  const adjusted = hasAmountAdjustment(order);
  const initialTotal = Number(order.total_original ?? order.total) || 0;
  const currentTotal = Number(order.total) || 0;
  const delta = currentTotal - initialTotal;
  const deltaSign = delta >= 0 ? '+' : '-';

  const discountRow = !adjusted && Number(order.descuento) > 0
    ? `<div class="print-item-main"><span>Descuento</span><span>-${formatMoney(order.descuento)}</span></div>`
    : '';

  const subtotalRow = adjusted
    ? `<div class="print-item-main"><span>Ref. web (antes ajuste)</span><span>${formatMoney(initialTotal)}</span></div>
       <div class="print-item-main"><span>Ajuste mostrador</span><span>${deltaSign}${formatMoney(Math.abs(delta))}</span></div>`
    : `<div class="print-item-main"><span>Subtotal</span><span>${formatMoney(order.subtotal)}</span></div>`;

  const adjustmentNoteHtml = adjusted
    ? `<div class="print-divider"></div>
       <div class="print-note">Nota: monto ajustado ${escapeHtml(state.config.nota_ajuste || DEFAULT_CONFIG.nota_ajuste)}.</div>`
    : '';

  const html = `
    <div class="print-ticket">
      <div class="print-footer" style="margin-top:0;font-weight:800;font-size:14px;">${escapeHtml(STORE_INFO.name)}</div>
      <div class="print-divider"></div>
      <div class="print-code-big">${escapeHtml(order.codigo || '-')}</div>
      <div class="print-meta">Hora: ${escapeHtml(hour)} hs</div>
      <div class="print-client-big">${escapeHtml(order.cliente_nombre || 'Cliente')}</div>
      <div class="print-meta">Tel: ${escapeHtml(order.cliente_telefono || '-')}</div>
      <div class="print-meta">Entrega: ${escapeHtml(delivery)}</div>
      <div class="print-meta">Pago: ${escapeHtml(payment)}</div>
      <div class="print-divider"></div>
      ${renderPrintItemsHtml(order.items, true)}
      <div class="print-divider"></div>
      ${subtotalRow}
      ${discountRow}
      <div class="print-item-main" style="font-size:15px;margin-top:4px;"><span>TOTAL</span><span>${formatMoney(currentTotal)}</span></div>
      ${adjustmentNoteHtml}
      <div class="print-divider"></div>
      <div class="print-footer">
        <div>${escapeHtml(STORE_INFO.address)}</div>
        <div>Tel/WA: ${escapeHtml(STORE_INFO.phone)}</div>
        <div>${escapeHtml(STORE_INFO.instagram)}</div>
      </div>
      ${renderCustomerQrBlock(order)}
    </div>
  `;
  triggerPrintHtml(html);
}

function getFilteredOrdersForCurrentStatus() {
  const q = state.search.trim().toLowerCase();
  return state.orders.filter(o => {
    if (o.estado !== state.activeStatus) return false;
    if (!q) return true;
    const hay = `${o.codigo || ''} ${o.cliente_nombre || ''} ${o.cliente_telefono || ''} ${o.club_sava_telefono || ''} ${o.entrega || ''}`.toLowerCase();
    return hay.includes(q);
  });
}

function printSummaryInternalTicket() {
  const filtered = getFilteredOrdersForCurrentStatus();
  if (!filtered.length) {
    showToast('No hay pedidos para imprimir en este estado');
    return;
  }

  const oldestFirst = [...filtered].sort((a, b) => new Date(a.creado_en || 0) - new Date(b.creado_en || 0));
  const statusLabel = STATUS_LABELS[state.activeStatus] || state.activeStatus;

  const blocks = oldestFirst.map(order => `
    <div class="print-summary-block">
      <div class="print-code-big">${escapeHtml(order.codigo || '-')}</div>
      <div class="print-meta">Hora: ${escapeHtml(formatHour(order.creado_en))} hs</div>
      <div class="print-client-big">${escapeHtml(order.cliente_nombre || 'Cliente')}</div>
      <div class="print-meta" style="margin-bottom:6px;">Entrega: ${escapeHtml(order.entrega || '-')}</div>
      ${renderPrintItemsHtml(order.items, true)}
    </div>
  `).join('');

  const html = `
    <div class="print-ticket">
      <div class="print-meta">RESUMEN INTERNO · ${escapeHtml(statusLabel.toUpperCase())} (${oldestFirst.length})</div>
      <div class="print-divider"></div>
      ${blocks}
      <div class="print-footer">ORDEN POR ANTIGÜEDAD</div>
    </div>
  `;
  triggerPrintHtml(html);
}

// --- Menú y tema ---
function setMenuOpen(open) {
  if (!els.headerMenu || !els.btnMenuToggle) return;
  els.headerMenu.classList.toggle('is-open', open);
  els.btnMenuToggle.setAttribute('aria-expanded', String(open));
}

function applyTheme(theme) {
  const isLight = theme === 'light';
  if (isLight) document.documentElement.setAttribute('data-theme', 'light');
  else document.documentElement.removeAttribute('data-theme');
  if (els.themeLabel) els.themeLabel.textContent = isLight ? 'Claro' : 'Oscuro';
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

// --- Auth + Realtime ---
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
    .limit(300);

  if (error) {
    console.error(error);
    showToast('Error al cargar pedidos');
    return;
  }
  state.orders = Array.isArray(data) ? data : [];
  updateCounts();
  renderActiveView();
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
        renderActiveView();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'configuracion' },
      payload => {
        if (payload.new && payload.new.id === 'default') {
          state.config = { ...DEFAULT_CONFIG, ...payload.new };
          showToast('Configuración sincronizada');
        }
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
    entregado: 0,
    cancelado: 0
  };
  state.orders.forEach(o => {
    if (counts[o.estado] !== undefined) counts[o.estado]++;
  });

  if (els.countNuevo) els.countNuevo.textContent = String(counts.nuevo);
  if (els.countPreparando) els.countPreparando.textContent = String(counts.preparando);
  if (els.countListo) els.countListo.textContent = String(counts.listo);
  if (els.countEnCamino) els.countEnCamino.textContent = String(counts.en_camino);
  if (els.countEntregado) els.countEntregado.textContent = String(counts.entregado);
  if (els.countCancelado) els.countCancelado.textContent = String(counts.cancelado);
}

function renderOrderItemsHtml(order) {
  const list = Array.isArray(order.items) ? order.items : [];
  if (!list.length) return '<div class="order-item-row"><span>Sin detalle de ítems</span></div>';

  const editable = order.estado === 'preparando';

  return list.map((it, idx) => {
    const isCombo = it.tipo_venta === 'combo' || String(it.categoria || '').toLowerCase() === 'combos';
    const isWeight = !isCombo && it.tipo_venta === 'peso';
    const step = isWeight ? 0.25 : 1;
    const qtyNum = Number(it.cantidad) || 0;
    const qtyLabel = isCombo
      ? `${qtyNum} combo${qtyNum > 1 ? 's' : ''}`
      : (isWeight ? `${qtyNum} kg` : `${qtyNum} un`);

    const compsHtml = isCombo && Array.isArray(it.components) && it.components.length
      ? `<div class="order-combo-comps">${it.components.map(c => {
        const u = c.tipo_venta === 'peso' ? `${c.cantidad} kg` : `${c.cantidad} un`;
        const noteC = c.nota_item ? ` (${c.nota_item})` : '';
        return `• ${escapeHtml(u)} ${escapeHtml(c.nombre)}${escapeHtml(noteC)}`;
      }).join('<br>')}</div>`
      : '';

    const noteHtml = it.nota ? `<div class="order-item-note">Nota: ${escapeHtml(it.nota)}</div>` : '';

    const rightSide = editable
      ? `<div class="qty-stepper">
          <button type="button" class="qty-step-btn" data-qty-order="${escapeHtml(order.id)}" data-qty-idx="${idx}" data-qty-delta="${-step}">−</button>
          <input
            type="number"
            class="qty-input"
            step="${step}"
            min="0"
            value="${escapeHtml(qtyNum)}"
            data-qty-input-order="${escapeHtml(order.id)}"
            data-qty-idx="${idx}"
            aria-label="Cantidad de ${escapeHtml(it.nombre)}"
          />
          <button type="button" class="qty-step-btn" data-qty-order="${escapeHtml(order.id)}" data-qty-idx="${idx}" data-qty-delta="${step}">+</button>
        </div>`
      : `<span class="order-item-qty">${escapeHtml(qtyLabel)}</span>`;

    return `
      <div class="order-item-row">
        <span>${escapeHtml(it.nombre)}</span>
        ${rightSide}
      </div>
      ${compsHtml}
      ${noteHtml}
    `;
  }).join('');
}

function syncSummaryButtonVisibility() {
  const supportsSummary = state.viewMode === 'orders'
    && !['entregado', 'cancelado'].includes(state.activeStatus);

  if (els.btnSummaryView) {
    els.btnSummaryView.hidden = !supportsSummary;
    if (!supportsSummary) state.summaryMode = false;
    els.btnSummaryView.classList.toggle('is-active', state.summaryMode);
    els.btnSummaryView.textContent = state.summaryMode ? 'Vista normal' : 'Vista resumida';
  }

  if (els.btnPrintSummary) {
    els.btnPrintSummary.hidden = state.viewMode !== 'orders';
  }
}

function renderSummaryOrders(filtered) {
  const oldestFirst = [...filtered].sort((a, b) => new Date(a.creado_en || 0) - new Date(b.creado_en || 0));

  els.ordersStack.innerHTML = oldestFirst.map(order => {
    const list = Array.isArray(order.items) ? order.items : [];
    const itemsText = list.length
      ? list.map(it => {
        const isCombo = it.tipo_venta === 'combo' || String(it.categoria || '').toLowerCase() === 'combos';
        const qty = isCombo ? `${it.cantidad} combo` : (it.tipo_venta === 'peso' ? `${it.cantidad} kg` : `${it.cantidad} un`);
        return `<div>• ${escapeHtml(qty)} ${escapeHtml(it.nombre)}</div>`;
      }).join('')
      : '<div>Sin detalle</div>';

    return `
      <article class="summary-card glass">
        <div class="summary-card-top">
          <span class="summary-client">${escapeHtml(order.cliente_nombre)}</span>
          <span class="summary-code">${escapeHtml(order.codigo)} · ${escapeHtml(formatHour(order.creado_en))} hs</span>
        </div>
        <div class="summary-delivery">Entrega: ${escapeHtml(order.entrega || '-')}</div>
        <div class="summary-items">${itemsText}</div>
      </article>
    `;
  }).join('');
}

function renderOrders() {
  if (!els.ordersStack) return;
  syncSummaryButtonVisibility();

  const filtered = getFilteredOrdersForCurrentStatus();

  if (els.ordersMeta) {
    const suffix = state.summaryMode ? ' · prioridad antigüedad' : '';
    els.ordersMeta.textContent = `${filtered.length} en ${STATUS_LABELS[state.activeStatus] || state.activeStatus}${suffix}`;
  }

  if (!filtered.length) {
    els.ordersStack.innerHTML = `<div class="empty-state glass">No hay pedidos en estado <strong>${escapeHtml(STATUS_LABELS[state.activeStatus] || state.activeStatus)}</strong>.</div>`;
    return;
  }

  if (state.summaryMode && !['entregado', 'cancelado'].includes(state.activeStatus)) {
    renderSummaryOrders(filtered);
    return;
  }

  els.ordersStack.innerHTML = filtered.map(order => {
    const isOpen = state.openIds.has(order.id);
    const isPrintOpen = state.openPrintMenuId === order.id;
    const isCancelled = order.estado === 'cancelado';
    const nextStatus = isCancelled ? null : getNextStatus(order.estado);
    const prevStatus = isCancelled ? 'nuevo' : getPrevStatus(order.estado);
    const waPhone = normalizePhoneForWa(order.cliente_telefono);
    const waAlreadySent = isNotifiedInStatus(order, order.estado);
    const isShipping = String(order.entrega || '').toLowerCase().includes('envío')
      || String(order.entrega || '').toLowerCase().includes('envio');

    const mustNotifyBeforePrep = order.estado === 'nuevo'
      && !Boolean(order.aviso_nuevo)
      && !Boolean(order.aviso_preparando);

    const discountHtml = Number(order.descuento) > 0
      ? `<div class="order-summary-line"><span>Descuento</span><span>-${formatMoney(order.descuento)}</span></div>`
      : '';

    const clubPhone = String(order.club_sava_telefono || '').trim();
    const clubBoxHtml = order.club_sava
      ? `<div class="meta-box is-club">
          <span class="meta-label">★ Club Sava — Teléfono del miembro</span>
          <span class="meta-value" data-copy-phone="${escapeHtml(clubPhone || order.cliente_telefono || '')}" style="cursor:pointer;">
            ${escapeHtml(clubPhone || order.cliente_telefono || 'No indicado')} 📋
          </span>
        </div>`
      : '';

    const cancelBannerHtml = isCancelled
      ? `<div class="cancel-banner">
          <strong>Pedido cancelado</strong>${order.cancelado_en ? ` · ${escapeHtml(formatHour(order.cancelado_en))} hs` : ''}
          ${order.motivo_cancelacion ? `<br>Motivo: ${escapeHtml(order.motivo_cancelacion)}` : ''}
        </div>`
      : '';

    const prepTotalSyncHtml = order.estado === 'preparando'
      ? `<div class="total-sync-box">
          <span>Monto total actual: <strong>${formatMoney(order.total)}</strong></span>
          <div style="display:flex;align-items:center;gap:6px;">
            <input
              type="number"
              class="qty-input"
              style="width:94px;"
              value="${escapeHtml((state.totalDraftByOrder[order.id] ?? Number(order.total)) || 0)}"
              data-total-draft-order="${escapeHtml(order.id)}"
              aria-label="Nuevo monto total"
            />
            <button type="button" class="btn-mini" data-save-total-order="${escapeHtml(order.id)}">
              Actualizar total
            </button>
          </div>
        </div>`
      : '';

    const showRequestPay = order.estado === 'listo' && isTransferOrder(order);
    const reqPayChecked = state.requestPaymentByOrder.has(order.id);
    const requestPayHtml = showRequestPay
      ? `<label class="request-pay-row">
          <span>Solicitar pago por transferencia en WhatsApp</span>
          <input type="checkbox" data-req-pay-order="${escapeHtml(order.id)}" ${reqPayChecked ? 'checked' : ''} />
        </label>`
      : '';

    let waLabel = 'Avisar WhatsApp';
    if (isCancelled) {
      waLabel = waAlreadySent ? '✓ Cancelación avisada (reenviar)' : 'Avisar cancelación (WA)';
    } else if (mustNotifyBeforePrep) {
      waLabel = 'Avisar WhatsApp y pasar a Preparando';
    } else if (waAlreadySent) {
      waLabel = '✓ Avisado en este estado (reenviar)';
    } else if (showRequestPay && reqPayChecked) {
      waLabel = 'Avisar y pedir pago (WA)';
    }

    const waClass = isCancelled
      ? (waAlreadySent ? 'is-sent' : 'is-cancel')
      : (waAlreadySent ? 'is-sent' : (showRequestPay && reqPayChecked ? 'is-pay' : ''));

    const printDropdownHtml = `
      <div class="print-dropdown">
        <button
          type="button"
          class="btn-secondary"
          data-toggle-print="${escapeHtml(order.id)}"
          aria-expanded="${isPrintOpen}"
        >
          Imprimir ▾
        </button>
        <div class="menu-popover glass print-popover ${isPrintOpen ? 'is-open' : ''}" role="menu">
          <button type="button" class="menu-item-btn" role="menuitem" data-print-order="${escapeHtml(order.id)}" data-print-type="internal">
            <span>Ticket interno</span>
          </button>
          <button type="button" class="menu-item-btn" role="menuitem" data-print-order="${escapeHtml(order.id)}" data-print-type="customer">
            <span>Ticket cliente</span>
          </button>
        </div>
      </div>
    `;

    const actionsHtml = isCancelled
      ? `<div class="order-actions">
          <div class="order-state-row">
            <button
              type="button"
              class="btn-secondary"
              data-set-status-id="${escapeHtml(order.id)}"
              data-target-status="nuevo"
            >
              ↺ Reabrir en Nuevo
            </button>
            <button
              type="button"
              class="btn-wa ${waClass}"
              data-wa-order-id="${escapeHtml(order.id)}"
              ${waPhone ? '' : 'disabled'}
            >
              ${escapeHtml(waLabel)}
            </button>
          </div>
          <div class="order-aux-row" style="grid-template-columns: 1fr;">
            ${printDropdownHtml}
          </div>
        </div>`
      : `<div class="order-actions">
          <div class="order-state-row">
            <button
              type="button"
              class="btn-secondary"
              data-set-status-id="${escapeHtml(order.id)}"
              data-target-status="${escapeHtml(prevStatus || '')}"
              ${prevStatus ? '' : 'disabled'}
            >
              ← Anterior
            </button>
            <button
              type="button"
              class="btn-primary"
              data-set-status-id="${escapeHtml(order.id)}"
              data-target-status="${escapeHtml(nextStatus || '')}"
              ${nextStatus && !mustNotifyBeforePrep ? '' : 'disabled'}
            >
              ${escapeHtml(NEXT_STATUS_LABELS[order.estado] || 'Entregado ✓')}
            </button>
          </div>
          ${mustNotifyBeforePrep ? '<div class="action-hint">Avisá primero por WhatsApp para pasar el pedido a Preparando.</div>' : ''}
          <div class="order-aux-row">
            <button
              type="button"
              class="btn-wa ${waClass}"
              data-wa-order-id="${escapeHtml(order.id)}"
              ${waPhone ? '' : 'disabled'}
            >
              ${escapeHtml(waLabel)}
            </button>
            ${printDropdownHtml}
            <button
              type="button"
              class="btn-cancel"
              data-cancel-order-id="${escapeHtml(order.id)}"
              title="Cancelar pedido"
            >
              Cancelar
            </button>
          </div>
        </div>`;

    return `
      <article class="order-pill-card glass ${isOpen ? 'is-open' : ''} ${isCancelled ? 'is-cancelled' : ''}" data-order-id="${escapeHtml(order.id)}">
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
              ${hasAmountAdjustment(order) ? '<span class="badge badge-preparando">Monto ajustado</span>' : ''}
            </div>
          </div>
          <div class="order-pill-right">
            <span class="order-total-chip">${formatMoney(order.total)}</span>
            <span class="order-chevron" aria-hidden="true">›</span>
          </div>
        </button>

        <div class="order-drawer">
          <div class="order-drawer-inner">
            ${cancelBannerHtml}
            <div class="order-meta-grid">
              <div class="meta-box">
                <span class="meta-label">Pedido / Hora</span>
                <span class="meta-value">${escapeHtml(order.codigo)} · ${escapeHtml(formatHour(order.creado_en))}</span>
              </div>
              <div class="meta-box">
                <span class="meta-label">Teléfono cliente</span>
                <span class="meta-value" data-copy-phone="${escapeHtml(order.cliente_telefono || '')}" style="cursor:pointer;">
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
              ${renderOrderItemsHtml(order)}
              ${prepTotalSyncHtml}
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

            ${requestPayHtml}
            ${actionsHtml}
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function getRangeLabel() {
  if (state.analyticsRange === 'day') return 'Hoy';
  if (state.analyticsRange === 'week') return 'Esta semana';
  if (state.analyticsRange === 'month') return 'Este mes';
  return state.analyticsDate || 'Fecha';
}

function renderAnalytics() {
  if (!els.analyticsView) return;
  syncSummaryButtonVisibility();
  const rangeLabel = getRangeLabel();
  if (els.ordersMeta) els.ordersMeta.textContent = `Análisis E-commerce · ${rangeLabel}`;

  const scopedOrders = filterOrdersByRange(state.orders, state.analyticsRange, state.analyticsDate);
  const deliveredOrders = scopedOrders.filter(o => o.estado === 'entregado');

  const sales = analyzeSales(scopedOrders);
  const statusDist = analyzeStatusDistribution(scopedOrders);
  const execTimes = analyzeExecutionTimes(scopedOrders, state.telemetry);
  const rollbacks = analyzeRollbacks(scopedOrders, state.telemetry);
  const payments = analyzePaymentMethods(deliveredOrders);
  const summaries = buildSmartSummaries(sales, statusDist, execTimes, rollbacks, payments, rangeLabel);

  const paymentsHtml = payments.length
    ? payments.map(p => `<div class="analysis-row"><span>${escapeHtml(p.method)} (${p.count})</span><strong>${formatMoney(p.total)}</strong></div>`).join('')
    : '<div class="analysis-row"><span>Sin ventas entregadas en este período</span></div>';

  const statusHtml = ALL_STATUSES.map(st =>
    `<div class="analysis-row"><span>${escapeHtml(STATUS_LABELS[st])}</span><strong>${statusDist.counts[st]}</strong></div>`
  ).join('');

  const topProductsHtml = sales.topProducts.length
    ? sales.topProducts.map(p => `<div class="analysis-row"><span>${escapeHtml(p.name)}</span><strong>${p.orders} ped. (${p.qty})</strong></div>`).join('')
    : '<div class="analysis-row"><span>Sin productos vendidos aún</span></div>';

  els.analyticsView.innerHTML = `
    <div class="analytics-range-bar glass">
      <button type="button" class="range-pill ${state.analyticsRange === 'day' ? 'is-active' : ''}" data-range="day">Día</button>
      <button type="button" class="range-pill ${state.analyticsRange === 'week' ? 'is-active' : ''}" data-range="week">Semana</button>
      <button type="button" class="range-pill ${state.analyticsRange === 'month' ? 'is-active' : ''}" data-range="month">Mes</button>
      <input type="date" class="date-input" id="analyticsDateInput" value="${escapeHtml(state.analyticsDate)}" aria-label="Ir a fecha específica" />
    </div>

    <div class="analytics-grid">
      <div class="kpi-card glass">
        <span class="kpi-label">Facturación (entregados)</span>
        <span class="kpi-value">${formatMoney(sales.totalRevenue)}</span>
        <span class="kpi-note">${sales.completedCount} venta(s) · dto. ${formatMoney(sales.totalDiscount)}</span>
      </div>
      <div class="kpi-card glass">
        <span class="kpi-label">Ticket promedio (AOV)</span>
        <span class="kpi-value">${formatMoney(sales.avgTicket)}</span>
        <span class="kpi-note">Bruto previo dto.: ${formatMoney(sales.grossBeforeDiscount)}</span>
      </div>
      <div class="kpi-card glass">
        <span class="kpi-label">Conversión</span>
        <span class="kpi-value">${sales.conversionRate.toFixed(1)}%</span>
        <span class="kpi-note">${sales.completedCount} de ${sales.totalOrders} pedidos</span>
      </div>
      <div class="kpi-card glass">
        <span class="kpi-label">Cancelaciones</span>
        <span class="kpi-value">${sales.cancellationRate.toFixed(1)}%</span>
        <span class="kpi-note">${sales.cancelledCount} cancel. · ${formatMoney(sales.lostRevenue)}</span>
      </div>
    </div>

    <div class="analytics-grid">
      <div class="kpi-card glass">
        <span class="kpi-label">Clientes únicos</span>
        <span class="kpi-value">${sales.uniqueCustomers}</span>
        <span class="kpi-note">Ingreso/cliente: ${formatMoney(sales.avgRevenuePerCustomer)}</span>
      </div>
      <div class="kpi-card glass">
        <span class="kpi-label">Tasa de recompra</span>
        <span class="kpi-value">${sales.repeatRate.toFixed(1)}%</span>
        <span class="kpi-note">${sales.repeatCustomers} recurrente(s)</span>
      </div>
      <div class="kpi-card glass">
        <span class="kpi-label">1er aviso WA</span>
        <span class="kpi-value">${escapeHtml(formatDuration(execTimes.avgFirstNotice))}</span>
        <span class="kpi-note">Desde ingreso</span>
      </div>
      <div class="kpi-card glass">
        <span class="kpi-label">Entrega total</span>
        <span class="kpi-value">${escapeHtml(formatDuration(execTimes.avgTotalDelivery))}</span>
        <span class="kpi-note">Nuevo → Entregado</span>
      </div>
    </div>

    <div class="analysis-section glass">
      <div class="analysis-title">Resúmenes inteligentes</div>
      ${summaries.map(s => `<p class="analysis-summary">• ${escapeHtml(s)}</p>`).join('')}
    </div>

    <div class="analysis-section glass">
      <div class="analysis-title">Top productos vendidos (entregados)</div>
      ${topProductsHtml}
    </div>

    <div class="analysis-section glass">
      <div class="analysis-title">Modalidad de entrega (entregados)</div>
      <div class="analysis-row"><span>Envío a domicilio (${sales.shippingCount})</span><strong>${formatMoney(sales.shippingRevenue)}</strong></div>
      <div class="analysis-row"><span>Retiro en local (${sales.pickupCount})</span><strong>${formatMoney(sales.pickupRevenue)}</strong></div>
      <div class="analysis-row"><span>Ventas Club Sava</span><strong>${sales.clubOrders}</strong></div>
    </div>

    <div class="analysis-section glass">
      <div class="analysis-title">Métodos de pago (entregados)</div>
      ${paymentsHtml}
    </div>

    <div class="analysis-section glass">
      <div class="analysis-title">Tiempos de ejecución y calidad</div>
      <div class="analysis-row"><span>Ingreso → Preparando</span><strong>${escapeHtml(formatDuration(execTimes.avgToPrep))}</strong></div>
      <div class="analysis-row"><span>Preparando → Listo</span><strong>${escapeHtml(formatDuration(execTimes.avgPrepToReady))}</strong></div>
      <div class="analysis-row"><span>Ingreso → Entregado</span><strong>${escapeHtml(formatDuration(execTimes.avgTotalDelivery))}</strong></div>
      <div class="analysis-row"><span>Retrocesos</span><strong>${rollbacks.count} (${rollbacks.rate.toFixed(1)}%)</strong></div>
    </div>

    <div class="analysis-section glass">
      <div class="analysis-title">Embudo por estado</div>
      ${statusHtml}
    </div>
  `;
}

function renderActiveView() {
  const isAnalytics = state.viewMode === 'analytics';
  if (els.ordersToolbar) els.ordersToolbar.hidden = isAnalytics;
  if (els.ordersStack) els.ordersStack.hidden = isAnalytics;
  if (els.analyticsView) els.analyticsView.hidden = !isAnalytics;
  if (els.btnNavAnalytics) els.btnNavAnalytics.classList.toggle('is-active', isAnalytics);

  if (isAnalytics) renderAnalytics();
  else renderOrders();
}

async function updateOrderItemsQuantity(orderId, idx, nextQty) {
  const order = state.orders.find(o => o.id === orderId);
  if (!order || !Array.isArray(order.items)) return;

  const cleanQty = Math.max(0, Number(nextQty) || 0);
  const nextItems = order.items.map((it, i) => (i === idx ? { ...it, cantidad: cleanQty } : it));

  const { error } = await sbClient
    .from('pedidos')
    .update({ items: nextItems })
    .eq('id', orderId);

  if (error) {
    console.error(error);
    showToast('No se pudo guardar la cantidad');
    return;
  }

  state.orders = state.orders.map(o => (o.id === orderId ? { ...o, items: nextItems } : o));
  renderOrders();
  showToast('Cantidad actualizada');
}

async function updateOrderTotalAmount(orderId, nextTotal) {
  const order = state.orders.find(o => o.id === orderId);
  if (!order) return;

  const cleanTotal = Math.max(0, Number(nextTotal) || 0);
  const originalBase = order.monto_ajustado && order.total_original !== null && order.total_original !== undefined
    ? Number(order.total_original)
    : (Number(order.total) || 0);

  const patch = {
    total: cleanTotal,
    total_original: originalBase,
    monto_ajustado: Math.abs(cleanTotal - originalBase) >= 1
  };

  const { error } = await sbClient
    .from('pedidos')
    .update(patch)
    .eq('id', orderId);

  if (error) {
    console.error(error);
    showToast('No se pudo actualizar el total');
    return;
  }

  delete state.totalDraftByOrder[orderId];
  state.orders = state.orders.map(o =>
    o.id === orderId ? { ...o, ...patch } : o
  );
  renderOrders();
  showToast('Total actualizado');
}

async function updateOrderStatus(orderId, targetStatus) {
  if (!targetStatus) return;
  const prevOrder = state.orders.find(o => o.id === orderId);
  const prevStatus = prevOrder?.estado || 'nuevo';

  const patch = { estado: targetStatus };
  if (targetStatus === 'nuevo' && prevStatus === 'cancelado') {
    patch.motivo_cancelacion = null;
    patch.cancelado_en = null;
  }

  const { error } = await sbClient
    .from('pedidos')
    .update(patch)
    .eq('id', orderId);

  if (error) {
    console.error(error);
    showToast('No se pudo actualizar el estado');
    renderActiveView();
    return;
  }

  if (prevOrder) recordStageTransition(prevOrder, prevStatus, targetStatus);
  state.requestPaymentByOrder.delete(orderId);
  state.openPrintMenuId = null;

  state.orders = state.orders.map(o => (o.id === orderId ? { ...o, ...patch } : o));
  updateCounts();
  renderActiveView();
  showToast(`Pedido movido a ${STATUS_LABELS[targetStatus]}`);
}

async function cancelOrder(orderId, reason, notifyWa) {
  const order = state.orders.find(o => o.id === orderId);
  if (!order) return;

  const patch = {
    estado: 'cancelado',
    motivo_cancelacion: reason || null,
    cancelado_en: new Date().toISOString()
  };

  const { error } = await sbClient
    .from('pedidos')
    .update(patch)
    .eq('id', orderId);

  if (error) {
    console.error(error);
    showToast('No se pudo cancelar el pedido');
    return;
  }

  const updatedOrder = { ...order, ...patch };
  state.orders = state.orders.map(o => (o.id === orderId ? updatedOrder : o));
  state.requestPaymentByOrder.delete(orderId);
  state.openPrintMenuId = null;
  updateCounts();
  renderActiveView();
  showToast(`Pedido ${order.codigo} cancelado`);

  if (notifyWa) {
    openWaComposeModal(updatedOrder, { statusOverride: 'cancelado' });
  }
}

// --- Gestos y eventos de pedidos ---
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

els.ordersStack?.addEventListener('change', e => {
  const qtyInput = e.target.closest('[data-qty-input-order]');
  if (qtyInput) {
    updateOrderItemsQuantity(qtyInput.dataset.qtyInputOrder, Number(qtyInput.dataset.qtyIdx), qtyInput.value);
    return;
  }

  const totalDraft = e.target.closest('[data-total-draft-order]');
  if (totalDraft) {
    state.totalDraftByOrder[totalDraft.dataset.totalDraftOrder] = totalDraft.value;
    return;
  }

  const reqPay = e.target.closest('[data-req-pay-order]');
  if (reqPay) {
    const id = reqPay.dataset.reqPayOrder;
    if (reqPay.checked) state.requestPaymentByOrder.add(id);
    else state.requestPaymentByOrder.delete(id);
    renderOrders();
  }
});

els.ordersStack?.addEventListener('click', e => {
  const printOption = e.target.closest('[data-print-order]');
  if (printOption) {
    e.preventDefault();
    e.stopPropagation();
    const orderId = printOption.getAttribute('data-print-order');
    const rawType = printOption.getAttribute('data-print-type');
    const type = rawType === 'customer' ? 'customer' : 'internal';
    const order = state.orders.find(o => String(o.id) === String(orderId));
    state.openPrintMenuId = null;
    renderOrders();
    if (order) printOrderTicket(order, type);
    return;
  }

  const togglePrintBtn = e.target.closest('[data-toggle-print]');
  if (togglePrintBtn) {
    e.stopPropagation();
    const id = togglePrintBtn.dataset.togglePrint;
    state.openPrintMenuId = state.openPrintMenuId === id ? null : id;
    renderOrders();
    return;
  }

  const stepBtn = e.target.closest('[data-qty-order]');
  if (stepBtn) {
    const id = stepBtn.dataset.qtyOrder;
    const idx = Number(stepBtn.dataset.qtyIdx);
    const delta = Number(stepBtn.dataset.qtyDelta) || 0;
    const order = state.orders.find(o => o.id === id);
    const current = Number(order?.items?.[idx]?.cantidad) || 0;
    updateOrderItemsQuantity(id, idx, Math.max(0, Number((current + delta).toFixed(2))));
    return;
  }

  const saveTotalBtn = e.target.closest('[data-save-total-order]');
  if (saveTotalBtn) {
    const id = saveTotalBtn.dataset.saveTotalOrder;
    const input = els.ordersStack.querySelector(`[data-total-draft-order="${id}"]`);
    const order = state.orders.find(o => o.id === id);
    const nextVal = input ? input.value : (state.totalDraftByOrder[id] ?? order?.total);
    updateOrderTotalAmount(id, nextVal);
    return;
  }

  const copyEl = e.target.closest('[data-copy-phone]');
  if (copyEl) {
    const phone = copyEl.dataset.copyPhone || '';
    if (phone && navigator.clipboard) {
      navigator.clipboard.writeText(phone).then(() => showToast('Teléfono copiado')).catch(() => {});
    }
    return;
  }

  const cancelBtn = e.target.closest('[data-cancel-order-id]');
  if (cancelBtn) {
    const order = state.orders.find(o => o.id === cancelBtn.dataset.cancelOrderId);
    if (order) openCancelOrderModal(order);
    return;
  }

  const waBtn = e.target.closest('[data-wa-order-id]');
  if (waBtn) {
    const order = state.orders.find(o => o.id === waBtn.dataset.waOrderId);
    if (!order) return;
    const reqPay = order.estado === 'listo' && isTransferOrder(order) && state.requestPaymentByOrder.has(order.id);
    const advanceToPreparing = order.estado === 'nuevo'
      && !Boolean(order.aviso_nuevo)
      && !Boolean(order.aviso_preparando);
    openWaComposeModal(order, { requestPayment: reqPay, advanceToPreparing });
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

// --- Eventos de análisis (rango y fecha) ---
els.analyticsView?.addEventListener('click', e => {
  const pill = e.target.closest('[data-range]');
  if (!pill) return;
  state.analyticsRange = pill.dataset.range;
  renderAnalytics();
});

els.analyticsView?.addEventListener('change', e => {
  if (e.target.id !== 'analyticsDateInput') return;
  state.analyticsDate = e.target.value || todayIsoDate();
  state.analyticsRange = 'date';
  renderAnalytics();
});

// --- Menú, modales y dock ---
els.btnMenuToggle?.addEventListener('click', e => {
  e.stopPropagation();
  const isOpen = els.headerMenu?.classList.contains('is-open');
  setMenuOpen(!isOpen);
});

document.addEventListener('click', e => {
  if (els.headerMenu?.classList.contains('is-open')) {
    if (!e.target.closest('#headerMenu') && !e.target.closest('#btnMenuToggle')) {
      setMenuOpen(false);
    }
  }
  if (state.openPrintMenuId && !e.target.closest('.print-dropdown')) {
    state.openPrintMenuId = null;
    renderOrders();
  }
});

els.btnNavAnalytics?.addEventListener('click', () => {
  state.viewMode = state.viewMode === 'analytics' ? 'orders' : 'analytics';
  setMenuOpen(false);
  renderActiveView();
});

els.btnNavPayments?.addEventListener('click', () => {
  setMenuOpen(false);
  openPaymentModal();
});

els.btnNavWaConfig?.addEventListener('click', () => {
  setMenuOpen(false);
  openWaSettingsModal();
});

els.btnCancelPayment?.addEventListener('click', closeAllModals);
els.modalPaymentSettings?.addEventListener('submit', async e => {
  e.preventDefault();
  const ok = await saveConfigPatch({
    alias: (els.payAlias?.value || '').trim(),
    cbu: (els.payCbu?.value || '').trim(),
    titular: (els.payHolder?.value || '').trim(),
    banco: (els.payBank?.value || '').trim(),
    nota_ajuste: (els.payAdjustmentNote?.value || '').trim()
  }, 'Métodos de pago guardados en todos los dispositivos');
  if (ok) closeAllModals();
});

els.btnCancelWaSettings?.addEventListener('click', closeAllModals);
els.modalWaSettings?.addEventListener('submit', async e => {
  e.preventDefault();
  const ok = await saveConfigPatch({
    wa_saludo: (els.waGreetingInput?.value || '').trim() || DEFAULT_CONFIG.wa_saludo,
    wa_mensaje_default: (els.waDefaultMsgInput?.value || '').trim() || DEFAULT_CONFIG.wa_mensaje_default
  }, 'Plantilla de WhatsApp actualizada');
  if (ok) closeAllModals();
});

els.btnCancelWaCompose?.addEventListener('click', closeAllModals);
els.modalWaCompose?.addEventListener('submit', async e => {
  e.preventDefault();
  const pending = state.pendingWa;
  const text = (els.waComposeText?.value || '').trim();
  closeAllModals();
  if (pending?.order && text) {
    await dispatchWaNotice(pending.order, text, {
      advanceToPreparing: pending.advanceToPreparing,
      statusForNotice: pending.statusForNotice
    });
  }
});

els.btnCancelOrderModal?.addEventListener('click', closeAllModals);
els.modalCancelOrder?.addEventListener('submit', async e => {
  e.preventDefault();
  const orderId = state.pendingCancelOrderId;
  const reason = (els.cancelReasonInput?.value || '').trim();
  const notifyWa = Boolean(els.cancelNotifyWaCheckbox?.checked);
  closeAllModals();
  if (orderId) {
    await cancelOrder(orderId, reason, notifyWa);
  }
});

els.modalBackdrop?.addEventListener('click', closeAllModals);

els.btnSummaryView?.addEventListener('click', () => {
  state.summaryMode = !state.summaryMode;
  renderOrders();
});

els.btnPrintSummary?.addEventListener('click', () => {
  printSummaryInternalTicket();
});

els.dockBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    state.viewMode = 'orders';
    state.activeStatus = btn.dataset.status;
    state.openPrintMenuId = null;
    els.dockBtns.forEach(b => b.classList.toggle('is-active', b === btn));
    renderActiveView();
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
  setMenuOpen(false);
});

els.btnRefresh?.addEventListener('click', async () => {
  els.btnRefresh.classList.add('is-spinning');
  showToast('Actualizando...');
  await Promise.all([fetchOrders(), fetchConfig()]);
  setTimeout(() => els.btnRefresh?.classList.remove('is-spinning'), 560);
  showToast('Pedidos al día');
});

els.btnLogout?.addEventListener('click', async () => {
  setMenuOpen(false);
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
  await Promise.all([fetchOrders(), fetchConfig()]);
  subscribeRealtime();
});

(async function init() {
  initTheme();
  const { data } = await sbClient.auth.getSession();
  if (data?.session) {
    showPanel();
    await Promise.all([fetchOrders(), fetchConfig()]);
    subscribeRealtime();
  } else {
    showLogin();
  }
})();
