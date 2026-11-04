/**
 * El índice y la búsqueda global (fase 2 · ítem 75).
 *
 * Este módulo es **superficie**, no una vista: lo monta el shell
 * (`src/app/rr-tree.mjs`) y lo usan el buscador de la barra y la vista
 * Datos (que lo pinta dentro de `#/datos`). **No importa ninguna vista**:
 * la arista es `rr-tree → indice → core`, no un ciclo.
 *
 * ## Las dos superficies
 *
 * 1. **El panel «Todo lo que hay»** dentro de `#/datos` (la ruta ya existe:
 *    no hay ruta nueva), agrupado por tipo, con la ficha de cada entrada:
 *    qué es, su **fuente con nombre humano** (ítem 95) y su **corte**; y
 *    enlazada a su ruta cuando la hay. Encabezado: **«293 fichas · 244
 *    piezas distintas»** (D17) y, debajo, la línea que explica la
 *    diferencia.
 * 2. **El buscador global** de la barra superior: al escribir, resultados en
 *    **dos grupos con título** — «En el mapa» (instantáneo, sin red) primero
 *    y «En toda la empresa» debajo, con su estado (cargando / con
 *    resultados / con error). **Un resultado por pieza** (D3): si la pieza
 *    tiene dos formas, el resultado las enseña debajo.
 *
 * ## Los mensajes (escritos, no improvisados)
 *
 * | Estado | Texto |
 * |---|---|
 * | Cargando | «Buscando en toda la empresa…» · *La primera vez tarda un poco. El mapa ya responde.* |
 * | Se cuelga (10 s) | «Esto está tardando más de lo normal.» · *Puedes esperar o volver a intentarlo.* · [Reintentar] |
 * | Falló | «No se pudo cargar todo lo que hay de RR.» · *Sin conexión. Ahora la búsqueda solo mira el mapa.* · [Reintentar] |
 * | Falló una fuente | «Se cargó 1 de 2 fuentes del índice. Falta el catálogo de diagramas.» · [Reintentar] |
 * | Sin coincidencias | «No hay nada con esa palabra.» · *Prueba con el nombre de un proceso, un cliente o un proyecto. Escríbelo en el buscador de arriba.* |
 *
 * El **detalle técnico** (el `HTTP 404`, el `TypeError`) no va a pantalla:
 * va a `registrar()` (ítem 86). En pantalla va la razón en llano.
 *
 * ## La red
 *
 * Este módulo **no pide nada por su cuenta**: pide al módulo de fuentes
 * (ítem 84), que es el único que hace `fetch` y el único que memoriza. La
 * primera pulsación **no bloquea** el mapa: el mapa filtra al instante
 * (local) y la carga global va detrás. «Reintentar» **borra la memo**
 * antes de pedir (§4.2, punto 5).
 */

import { nombreDeFuente } from '../data/nombres-fuente.mjs';
import { fechaCorta } from '../core/texto.mjs';
import {
  ROTULO_SIN_DOCUMENTAR,
  TITULOS_TIPO,
  TIPOS_INDICE,
  piezasQueCasan,
  tituloDeGrupo,
} from '../core/indice.mjs';

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

/** Los 10 s del aviso de «está tardando» (un valor a calibrar, no un dato). */
export const SEGUNDOS_DE_ESPERA = 10;

/** Los mensajes, tal cual (no se improvisan en el momento). */
export const MENSAJES = Object.freeze({
  cargando: {
    titulo: 'Buscando en toda la empresa…',
    detalle: 'La primera vez tarda un poco. El mapa ya responde.',
  },
  tardando: {
    titulo: 'Esto está tardando más de lo normal.',
    detalle: 'Puedes esperar o volver a intentarlo.',
  },
  fallo: {
    titulo: 'No se pudo cargar todo lo que hay de RR.',
    detalle: 'Sin conexión. Ahora la búsqueda solo mira el mapa.',
  },
  sinCoincidencias: {
    titulo: 'No hay nada con esa palabra.',
    detalle: 'Prueba con el nombre de un proceso, un cliente o un proyecto. Escríbelo en el buscador de arriba.',
  },
});

/**
 * El mensaje de una fuente que falta: «Se cargó 1 de 2 fuentes del índice.
 * Falta el catálogo de diagramas.» Es una **plantilla**, no un literal.
 *
 * @param {Array<{nombre: string, estado: string}>} fuentes
 * @returns {string}
 */
export function mensajeDeFuentes(fuentes = []) {
  const cargadas = fuentes.filter((fuente) => fuente.estado === 'cargada');
  const faltan = fuentes.filter((fuente) => fuente.estado !== 'cargada');
  if (!faltan.length) return '';
  const nombres = faltan.map((fuente) => fuente.nombre).join(' y ');
  return `Se cargó ${cargadas.length} de ${fuentes.length} fuentes del índice. Falta ${nombres}.`;
}

/** El texto de la fuente de una ficha, con el nombre humano (ítem 95). */
export function textoDeFuente(entrada) {
  const fuente = String(entrada?.fuente ?? '').trim();
  if (!fuente) return ROTULO_SIN_DOCUMENTAR;
  const nombre = nombreDeFuente(fuente).nombre || fuente;
  return `Fuente: ${nombre}`;
}

/** El texto del corte de una ficha: «Verificado hasta: 26/09/2026». */
export function textoDeCorte(entrada) {
  const corte = String(entrada?.corte ?? '').trim();
  return `Verificado hasta: ${corte ? fechaCorta(corte) : '—'}`;
}

/** El texto del enlace de una ficha («Ver el cuadro», «Ver el diagrama»). */
export function textoDeEnlace(tipo) {
  if (tipo === 'nodo') return 'Ver el cuadro';
  if (tipo === 'diagrama') return 'Ver el diagrama';
  return 'Ver';
}

/**
 * El módulo de superficie.
 *
 * @param {object} [opciones]
 * @param {Element} [opciones.panel] el `<section data-indice-panel>`
 * @param {Element} [opciones.resultados] el `<div data-buscar-resultados>`
 * @param {(consulta: string) => object[]} [opciones.buscarEnMapa] la
 *   búsqueda **local** del mapa (instantánea, sin red)
 * @param {(entrada: object) => void} [opciones.alElegir] el shell navega
 * @param {(mensaje: string) => void} [opciones.avisar] el toast
 * @returns {object}
 */
export function createIndice({ panel, resultados, buscarEnMapa, alElegir, avisar } = {}) {
  /** El índice ya cargado (o `null`). */
  let indice = null;
  /** Las fuentes del índice y cómo quedaron. */
  let fuentes = [];
  /** Un contador para que una respuesta vieja no pise a una nueva. */
  let peticion = 0;
  /** El temporizador del aviso de «está tardando». */
  let temporizador = null;
  /** Si ya se pidió el índice alguna vez (para no volver a pedirlo). */
  let cargando = null;

  // ── La caja de resultados de la barra ────────────────────────────────

  const grupoMapa = resultados ? $('[data-buscar-grupo="mapa"]', resultados) : null;
  const grupoEmpresa = resultados ? $('[data-buscar-grupo="empresa"]', resultados) : null;
  const listaMapa = grupoMapa ? $('.searchbar__lista', grupoMapa) : null;
  const listaEmpresa = grupoEmpresa ? $('.searchbar__lista', grupoEmpresa) : null;
  const estadoEmpresa = grupoEmpresa ? $('[data-buscar-estado]', grupoEmpresa) : null;

  function abrir() {
    if (!resultados) return;
    resultados.hidden = false;
  }

  function cerrar() {
    if (!resultados) return;
    // Cerrar la caja **cancela** la búsqueda en curso: si arrives más
    // tarde, no vuelve a abrirla.
    peticion += 1;
    resultados.hidden = true;
    if (listaMapa) listaMapa.replaceChildren();
    if (listaEmpresa) listaEmpresa.replaceChildren();
    if (estadoEmpresa) estadoEmpresa.replaceChildren();
  }

  /** El estado de una ficha: su fuente, su corte y, si tiene, su enlace. */
  function pintarFicha(entrada, { conEnlace = true } = {}) {
    const item = document.createElement('li');
    item.className = 'indice__entrada';
    item.dataset.indiceTipo = entrada.tipo;

    const titulo = document.createElement('span');
    titulo.className = 'indice__entrada-titulo';
    titulo.textContent = entrada.titulo;
    item.append(titulo);

    const fuente = document.createElement('span');
    fuente.className = 'indice__entrada-fuente';
    fuente.textContent = textoDeFuente(entrada);
    item.append(fuente);

    const corte = document.createElement('span');
    corte.className = 'indice__entrada-corte';
    corte.textContent = textoDeCorte(entrada);
    item.append(corte);

    if (conEnlace && entrada.ruta) {
      const enlace = document.createElement('a');
      enlace.className = 'indice__entrada-enlace';
      enlace.href = entrada.ruta;
      enlace.textContent = textoDeEnlace(entrada.tipo);
      item.append(enlace);
    }
    return item;
  }

  /**
   * Un resultado del buscador: el botón (si hay a dónde ir) y, debajo, las
   * formas de la pieza con su fuente y su corte.
   */
  function pintarResultado(pieza) {
    const item = document.createElement('li');
    item.className = 'searchbar__resultado';

    const navegable = pieza.formas.find((forma) => forma.ruta);
    if (navegable) {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'searchbar__titulo';
      boton.dataset.buscarRuta = navegable.ruta;
      boton.dataset.buscarTipo = navegable.tipo;
      boton.textContent = pieza.titulo;
      boton.addEventListener('click', () => {
        cerrar();
        if (typeof alElegir === 'function') alElegir(navegable, pieza);
      });
      item.append(boton);
    } else {
      // Sin ruta **no** es interactivo: no hay a dónde ir y no se puede pulsar.
      const texto = document.createElement('span');
      texto.className = 'searchbar__titulo';
      texto.textContent = pieza.titulo;
      item.append(texto);
    }

    if (pieza.formas.length > 1) {
      const formas = document.createElement('ul');
      formas.className = 'searchbar__formas';
      for (const forma of pieza.formas) {
        const fila = document.createElement('li');
        fila.className = 'searchbar__forma';
        const nombre = document.createElement('span');
        nombre.className = 'searchbar__forma-nombre';
        nombre.textContent = forma.titulo;
        fila.append(nombre);
        const tipo = document.createElement('span');
        tipo.className = 'searchbar__forma-tipo';
        tipo.textContent = TITULOS_TIPO[forma.tipo] ?? forma.tipo;
        fila.append(tipo);
        const fuente = document.createElement('span');
        fuente.className = 'searchbar__forma-fuente';
        fuente.textContent = textoDeFuente(forma);
        fila.append(fuente);
        const corte = document.createElement('span');
        corte.className = 'searchbar__forma-corte';
        corte.textContent = textoDeCorte(forma);
        fila.append(corte);
        if (forma.ruta) {
          const enlace = document.createElement('a');
          enlace.className = 'searchbar__forma-enlace';
          enlace.href = forma.ruta;
          enlace.textContent = textoDeEnlace(forma.tipo);
          fila.append(enlace);
        }
        formas.append(fila);
      }
      item.append(formas);
    }
    return item;
  }

  /** El grupo «En el mapa»: instantáneo, sin red. */
  function pintarGrupoMapa(consulta) {
    if (!listaMapa) return;
    const nodos = typeof buscarEnMapa === 'function' ? (buscarEnMapa(consulta) ?? []) : [];
    // Una ficha que ya sale en «En toda la empresa» (con sus formas) **no**
    // se repite aquí: el buscador muestra **un resultado por pieza**.
    const enPieza = new Set();
    if (indice) {
      for (const pieza of indice.piezas) {
        if (pieza.formas.length < 2) continue;
        for (const forma of pieza.formas) enPieza.add(`${forma.tipo}:${forma.id}`);
      }
    }
    const visibles = nodos.filter((nodo) => !enPieza.has(`nodo:${nodo.id}`));
    listaMapa.replaceChildren(...visibles.map((nodo) => {
      const item = document.createElement('li');
      item.className = 'searchbar__resultado';
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'searchbar__titulo';
      boton.dataset.buscarRuta = `#proceso/${encodeURIComponent(nodo.id)}`;
      boton.dataset.buscarTipo = 'nodo';
      boton.textContent = nodo.title;
      boton.addEventListener('click', () => {
        cerrar();
        if (typeof alElegir === 'function') alElegir({ tipo: 'nodo', id: nodo.id, titulo: nodo.title, ruta: boton.dataset.buscarRuta }, null);
      });
      item.append(boton);
      return item;
    }));
    const grupo = grupoMapa;
    if (grupo) grupo.hidden = visibles.length === 0;
  }

  /** El estado del grupo «En toda la empresa». */
  function pintarEstado(mensaje, { reintentar = false } = {}) {
    if (!estadoEmpresa) return;
    estadoEmpresa.replaceChildren();
    if (!mensaje) return;
    const titulo = document.createElement('strong');
    titulo.className = 'searchbar__estado-titulo';
    titulo.textContent = mensaje.titulo;
    estadoEmpresa.append(titulo);
    if (mensaje.detalle) {
      const detalle = document.createElement('span');
      detalle.className = 'searchbar__estado-detalle';
      detalle.textContent = mensaje.detalle;
      estadoEmpresa.append(detalle);
    }
    if (reintentar) {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'button button-outline searchbar__reintentar';
      boton.dataset.buscarReintentar = '';
      boton.textContent = 'Reintentar';
      boton.addEventListener('click', () => reintentar());
      estadoEmpresa.append(boton);
    }
  }

  /** El grupo «En toda la empresa»: las piezas que casan. */
  function pintarGrupoEmpresa(consulta) {
    if (!listaEmpresa) return;
    const piezas = indice ? piezasQueCasan(indice, consulta) : [];
    listaEmpresa.replaceChildren(...piezas.map((pieza) => pintarResultado(pieza)));
    const grupo = grupoEmpresa;
    if (grupo) grupo.hidden = false;

    if (!indice) {
      pintarEstado(MENSAJES.cargando);
      return;
    }
    const fallidas = fuentes.filter((fuente) => fuente.estado !== 'cargada');
    if (fallidas.length && fallidas.length === fuentes.length) {
      // No llegó **nada** del índice: el buscador vuelve a mirar solo el mapa.
      pintarEstado(MENSAJES.fallo, { reintentar: true });
      return;
    }
    if (!piezas.length) {
      pintarEstado(
        fallidas.length
          ? {
            titulo: MENSAJES.sinCoincidencias.titulo,
            detalle: `${MENSAJES.sinCoincidencias.detalle} ${mensajeDeFuentes(fuentes)}`,
          }
          : MENSAJES.sinCoincidencias,
        { reintentar: fallidas.length > 0 },
      );
      return;
    }
    if (fallidas.length) {
      // El fallo es **por fuente**: el índice se armó con la que sí llegó.
      pintarEstado({ titulo: mensajeDeFuentes(fuentes), detalle: '' }, { reintentar: true });
      return;
    }
    pintarEstado(null);
  }

  /**
   * Pide el índice (al módulo de fuentes) y lo guarda.
   *
   * El índice es **derivado**: se calcula **cuando se pide**, sobre lo
   * materializado, y **no** se cachea (§4.1, regla 4). Si alguien cambia
   * la base en «Datos», el panel y el buscador enseñan el inventario
   * nuevo, no el de antes. Lo que **sí** está memorizado es el fichero
   * descargado (eso vive en el módulo de fuentes, ítem 84).
   */
  async function pedirIndice() {
    if (!cargando) {
      cargando = (async () => {
        const { obtenerIndice } = await import('../core/fuentes.mjs');
        const respuesta = await obtenerIndice();
        indice = respuesta.indice;
        fuentes = respuesta.fuentes;
        return indice;
      })().finally(() => {
        // La llamada siguiente **vuelve a calcular** el índice: no queda
        // cacheado en la capa de superficie.
        cargando = null;
      });
    }
    return cargando;
  }

  /** «Reintentar» borra la memo antes de pedir (§4.2, punto 5). */
  async function reintentar() {
    try {
      const { olvidar } = await import('../core/fuentes.mjs');
      olvidar('base');
      olvidar('catalogo');
    } catch {
      /* sin módulo de fuentes no hay memo que borrar */
    }
    cargando = null;
    indice = null;
    const consulta = resultados?.dataset?.buscarConsulta ?? '';
    if (consulta) buscar(consulta);
  }

  /**
   * La búsqueda global.
   *
   * @param {string} consulta
   */
  async function buscar(consulta) {
    const texto = String(consulta ?? '').trim();
    if (resultados) resultados.dataset.buscarConsulta = texto;
    if (!texto) {
      cerrar();
      return;
    }
    const marca = ++peticion;
    abrir();
    pintarGrupoMapa(texto);
    // El aviso de «cargando» solo aparece si el índice **todavía no** está:
    // si ya se cargó, la respuesta es instantánea y no parpadea.
    if (!indice) pintarEstado(MENSAJES.cargando);
    if (estadoEmpresa) {
      // El grupo de la empresa se muestra aunque esté cargando: el estado
      // («Buscando en toda la empresa…») vive en él.
      estadoEmpresa.parentElement?.removeAttribute('hidden');
    }
    window.clearTimeout(temporizador);
    temporizador = window.setTimeout(() => {
      if (marca !== peticion) return;
      pintarEstado(MENSAJES.tardando, { reintentar: true });
    }, SEGUNDOS_DE_ESPERA * 1000);

    try {
      await pedirIndice();
    } catch {
      if (marca !== peticion) return;
      window.clearTimeout(temporizador);
      indice = null;
      pintarEstado(MENSAJES.fallo, { reintentar: true });
      return;
    }
    if (marca !== peticion) return;
    window.clearTimeout(temporizador);
    // Con el índice ya cargado, el grupo del mapa se repinta sin las fichas
    // que salen (con sus formas) en «En toda la empresa».
    pintarGrupoMapa(texto);
    pintarGrupoEmpresa(texto);
  }

  // ── El panel «Todo lo que hay» ───────────────────────────────────────

  /**
   * Pinta el panel dentro de `#/datos`.
   *
   * @param {object} [datos] el índice ya calculado (si no, se pide)
   */
  async function pintarPanel(datos = null) {
    if (!panel) return;
    const cabecera = $('[data-indice-cifra]', panel);
    const nota = $('[data-indice-nota]', panel);
    const grupos = $('[data-indice-grupos]', panel);
    if (!grupos) return;
    let actual = datos;
    if (!actual) {
      grupos.replaceChildren();
      if (cabecera) cabecera.textContent = 'Cargando todo lo que hay de RR…';
      try {
        // El índice se **vuelve a calcular** (no está cacheado): el panel
        // enseña lo que hay ahora, no lo que había antes de un cambio.
        actual = await pedirIndice();
      } catch {
        if (cabecera) cabecera.textContent = 'No se pudo cargar todo lo que hay de RR.';
        return;
      }
    }
    const resumen = actual.resumen;
    if (cabecera) {
      cabecera.textContent = `${resumen.fichas} fichas · ${resumen.piezas} piezas distintas`;
    }
    if (nota) {
      nota.textContent = resumen.fichasConVariasFormas
        ? `${resumen.fichasConVariasFormas} fichas describen una pieza que ya aparece en otra parte: el buscador las muestra una vez, con sus formas.`
        : '';
    }
    const bloques = [];
    for (const tipo of TIPOS_INDICE) {
      const entradas = actual.porTipo[tipo] ?? [];
      if (!entradas.length) continue;
      const grupo = document.createElement('li');
      grupo.className = 'indice__grupo';
      grupo.dataset.indiceGrupo = tipo;

      const titulo = document.createElement('h3');
      titulo.className = 'indice__grupo-titulo';
      titulo.textContent = TITULOS_TIPO[tipo];
      grupo.append(titulo);

      const conteo = document.createElement('p');
      conteo.className = 'indice__grupo-conteo';
      conteo.textContent = tituloDeGrupo(tipo, entradas.length);
      grupo.append(conteo);

      const lista = document.createElement('ul');
      lista.className = 'indice__entradas';
      lista.replaceChildren(...entradas.map((entrada) => pintarFicha(entrada)));
      grupo.append(lista);
      bloques.push(grupo);
    }
    grupos.replaceChildren(...bloques);
  }

  return {
    buscar,
    cerrar,
    pintarPanel,
    /** El índice ya cargado (o `null`). */
    get indice() { return indice; },
    get fuentes() { return fuentes; },
    /** Las fichas sin documento (136): las que no tienen fuente ni corte. */
    sinDocumentar() { return indice?.sinDocumentar ?? []; },
    /** El título visible de un tipo (el vocabulario vive en el núcleo). */
    tituloDeTipo(tipo) { return TITULOS_TIPO[tipo] ?? tipo; },
    pedirIndice,
  };
}
