// Portada «Hoy» del Atlas (corte operativo del 4-dic-2026).
// Resume lo confirmado, lo programado y lo pendiente sin presentar como vivo
// un inventario que todavía depende de Dirección y de los catálogos de Drive.
import { CORTE, ESTADOS_CLIENTE } from '../data/corte-manual.mjs';
import { flujosPublicos } from '../data/flujos-publicos.mjs';

const ICONO = { verde: '✓', mostaza: '●', rojo: '✕' };

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const titulo = (t) => {
  const s = String(t || '').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function html() {
  const clientes = ESTADOS_CLIENTE.map(([estado, nombre]) => {
    const lista = CORTE.clientes.filter((c) => c.estado === estado);
    return `<div class="ph-col"><h3>${nombre} <span class="ph-num">${lista.length}</span></h3>${
      lista.length ? `<ul>${lista.map((c) => `<li><strong>${esc(c.nombre)}</strong><small>${esc(c.detalle)}</small></li>`).join('')}</ul>` : '<p class="ph-vacio">Ninguno.</p>'
    }</div>`;
  }).join('');
  const atenciones = CORTE.atenciones.map((item) => `<li><strong>${esc(item.titulo)}</strong><span>${esc(item.detalle)}</span></li>`).join('');
  const porRevisar = CORTE.desarrollos.filter((d) => d.semaforo !== 'verde').length;
  const desarrollos = CORTE.desarrollos.map((d) => `<li class="ph-dev ph-dev--${d.semaforo}">
      <span class="ph-dev__nombre">${esc(d.nombre)}</span>
      <span class="ph-chip ph-chip--${d.semaforo}"><span aria-hidden="true">${ICONO[d.semaforo]} </span>${esc(d.estado)}</span>
      ${d.enlace ? `<a class="ph-link" href="${esc(d.enlace)}" target="_blank" rel="noopener">Revisar ↗</a>` : ''}
    </li>`).join('');
  const inventario = CORTE.desarrollosInventariados.map((nombre) => `<li>${esc(nombre)}</li>`).join('');
  const macroflujos = CORTE.macroflujos.map((flujo, index) => `<li class="ph-macro">
      <span class="ph-macro__num">${index + 1}</span>
      <span><strong>${esc(flujo.nombre)}</strong><small>${esc(flujo.recorrido)}</small></span>
    </li>`).join('');
  const flujos = flujosPublicos.map((f) => `<li><a class="ph-flujo" href="#flujo/${encodeURIComponent(f.id)}">
      <span class="ph-flujo__area">${esc(f.area_nombre || 'Proceso')}</span>
      <span class="ph-flujo__titulo">${esc(titulo(f.titulo))}</span>
      <span aria-hidden="true" class="ph-flujo__flecha">→</span></a></li>`).join('');
  return `
    <div class="ph-cabecera">
      <div>
        <p class="ph-eyebrow">Atlas operativo · Centro de operación</p>
        <h1>Lo que sabemos de RR hoy</h1>
        <p class="ph-sub">Estado de clientes, pendientes de Dirección, inventario de desarrollos y macroflujos. Cada dato conserva su nivel de certeza y su fecha de corte.</p>
      </div>
      <a class="ph-boton" href="#mapa">Explorar mapa completo →</a>
    </div>
    <p class="ph-franja-corte" role="note"><span aria-hidden="true">◆ </span>${esc(CORTE.etiqueta)}.</p>
    <section class="ph-franja ph-franja--atencion" aria-labelledby="ph-atencion"><h2 id="ph-atencion">Atención requerida <span class="ph-num">${CORTE.atenciones.length}</span></h2>
      <ul class="ph-atenciones">${atenciones}</ul></section>
    <section class="ph-franja" aria-labelledby="ph-clientes"><h2 id="ph-clientes">Relaciones con clientes <span class="ph-num">${CORTE.clientes.length}</span></h2><div class="ph-cols">${clientes}</div></section>
    <section class="ph-franja" aria-labelledby="ph-desarrollos"><h2 id="ph-desarrollos">Desarrollos prioritarios <span class="ph-num">${CORTE.desarrollos.length}</span></h2>
      <p class="ph-nota">Regla RR: repositorio canónico, responsable, despliegue y versión deben estar verificados. <strong>${porRevisar} requieren revisión.</strong></p>
      <ul class="ph-devs">${desarrollos}</ul>
      <details class="ph-inventario"><summary>Ver inventario ampliado encontrado en Drive <span class="ph-num">${CORTE.desarrollosInventariados.length}</span></summary><ul>${inventario}</ul></details></section>
    <section class="ph-franja" aria-labelledby="ph-macroflujos"><h2 id="ph-macroflujos">Macroflujos operativos <span class="ph-num">${CORTE.macroflujos.length}</span></h2>
      <p class="ph-nota">La empresa se recorre desde la oportunidad hasta el aprendizaje y la mejora.</p>
      <ol class="ph-macroflujos">${macroflujos}</ol></section>
    <section class="ph-franja" aria-labelledby="ph-flujos"><h2 id="ph-flujos">Procesos documentados <span class="ph-num">${flujosPublicos.length}</span></h2>
      <p class="ph-nota">Abre un proceso para ver el paso a paso documentado.</p>
      <ul class="ph-flujos">${flujos}</ul></section>`;
}

export function montarPortada() {
  const app = document.getElementById('rr-app');
  const shell = document.querySelector('main.shell');
  if (!app || !shell || document.querySelector('[data-portada]')) return;
  const portada = document.createElement('section');
  portada.className = 'portada-hoy';
  portada.setAttribute('data-portada', '');
  portada.setAttribute('aria-label', 'Portada Hoy del Atlas');
  portada.innerHTML = html();
  shell.parentNode.insertBefore(portada, shell);

  const aplicar = () => {
    const h = String(location.hash || '');
    const enPortada = h === '' || h === '#' || h === '#hoy' || h === '#top';
    app.dataset.vista = enPortada ? 'hoy' : 'mapa';
    portada.hidden = !enPortada;
    if (!enPortada && h === '#mapa') {
      // El mapa se midió oculto: se encuadra de nuevo ya visible.
      requestAnimationFrame(() => document.querySelector('[data-action="fit"]')?.click());
    }
  };
  window.addEventListener('hashchange', aplicar);
  // Buscar o añadir un nodo desde la portada lleva al mapa (si no, no se veía nada).
  const alMapa = () => { if (app.dataset.vista === 'hoy') location.hash = '#mapa'; };
  document.querySelector('[data-search-input]')?.addEventListener('input', alMapa);
  document.querySelector('[data-action="search"]')?.addEventListener('click', alMapa, true);
  document.querySelector('.topbar [data-action="add-node"]')?.addEventListener('click', alMapa, true);
  aplicar();
}
