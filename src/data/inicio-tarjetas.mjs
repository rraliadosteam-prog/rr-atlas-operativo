// Tarjetas del panel «Inicio» de la vista dividida (item 6 del encargo).
// Solo nombre canónico, estado y una nota corta: nunca cifras, nunca datos
// personales, nunca cuentas. Cada registro trae su fuente y su corte.
//
// ── Respaldo temporal (fase 2 · ítem 26) ────────────────────────────────
// Esta lista **ya no es la fuente**: es una **copia vigilada** de la lista
// canónica de clientes, que es `src/data/base/clientes.json`. La puerta
// `verificar:cierre:final` compara las dos **id por id y estado por estado**
// (11 clientes) y **falla** si difieren, así que la copia no puede quedarse
// vieja sin que nadie se entere. `scripts/verificar-dividido.mjs` exige
// además 11 tarjetas: la lista no puede cambiar de tamaño sin romper esa
// puerta.
//
// El archivo **sigue siendo síncrono y sigue llevando la lista escrita**:
// no puede leer el JSON (el navegador no soporta
// `import … with { type: 'json' }`, ver `scripts/build.mjs:87-96`) y sus dos
// consumidores (`src/app/bpmn-view.mjs:13` y
// `scripts/verificar-cierre-final.mjs:47`) lo importan de forma síncrona.
//
// Regla de estado (decisión del dueño): activo = `estado === 'activo'`.
// Activos: **BOGA, Candilejas + 553 e IMF Weddings**. Los demás, en pausa.
// El estado nunca se inventa: si la fuente no lo dice, va «sin confirmar».
//
// «IMF Visions» **no** puede aparecer como nombre de cliente: por decisión
// del 2026-11-02 (21:33) «IMF Weddings» e «IMF Visions» son **el mismo**
// cliente, y en la interfaz queda un solo nombre. La fuente que dice
// «IMF Visions» se sigue citando en la nota de la tarjeta.
//
// Los 9 `SERVICIOS` de abajo **no tienen fuente canónica**: no existe una
// lista de servicios en `src/data/base/*.json`. Por eso **no se les inventa
// una** y **no se les pone fecha** de lista; cada servicio cita la fuente
// que sí conoce (el manual de los bots de RR) y su corte.

export const ESTADOS = {
  activo: { label: 'Activo', tone: 'ok' },
  'en construcción': { label: 'En construcción', tone: 'warn' },
  'en desarrollo': { label: 'En desarrollo', tone: 'warn' },
  pausado: { label: 'Pausado', tone: 'bad' },
  prospecto: { label: 'Prospecto', tone: 'info' },
  histórico: { label: 'Histórico', tone: 'info' },
  'sin confirmar': { label: 'Sin confirmar', tone: 'info' },
};

export const CLIENTES = [
  {
    id: 'cliente-candilejas',
    nombre: 'Candilejas + 553',
    estado: 'activo',
    nota: 'Proyecto multi-sede: pedidos, panel de cocina y meseros, NFC en mesas.',
    fuente: '20_Empresa/proyectos.md',
    corte: '2026-10-14',
  },
  {
    id: 'cliente-wundeer',
    nombre: 'Wundeer',
    estado: 'pausado',
    nota: 'Desarrollo, contenido y pauta. Contrato pendiente de confirmar.',
    fuente: '20_Empresa/proyectos.md',
    corte: '2026-10-14',
  },
  {
    id: 'cliente-boga',
    nombre: 'BOGA',
    estado: 'activo',
    nota: 'Relación comercial activa.',
    fuente: '00_RUTAS.md',
    corte: '2026-09-26',
  },
  {
    id: 'cliente-imf',
    nombre: 'IMF Weddings',
    estado: 'activo',
    nota: 'Relación comercial activa. Es el mismo cliente que en las fuentes aparece como «IMF Visions».',
    fuente: '00_RUTAS.md',
    corte: '2026-09-26',
  },
  {
    id: 'cliente-satiro',
    nombre: 'Satiro_Sushi',
    estado: 'pausado',
    nota: 'Relación pausada.',
    fuente: '00_RUTAS.md',
    corte: '2026-09-26',
  },
  {
    id: 'cliente-amsterdam',
    nombre: 'Amsterdam',
    estado: 'pausado',
    nota: 'Nombre canónico registrado en el inventario de rutas.',
    fuente: '00_RUTAS.md',
    corte: '2026-09-26',
  },
  {
    id: 'cliente-zapatos',
    nombre: 'Zapatos / Shoes Colombia',
    estado: 'pausado',
    nota: 'La relación misma está sin confirmar.',
    fuente: '00_RUTAS.md',
    corte: '2026-09-26',
  },
  {
    id: 'cliente-anheyca',
    nombre: 'Turismo Anheyca',
    estado: 'pausado',
    nota: 'Relación sin documentar.',
    fuente: '00_RUTAS.md',
    corte: '2026-09-26',
  },
  {
    id: 'cliente-charly-brown',
    nombre: 'Billares Charly Brown',
    estado: 'pausado',
    nota: 'Relación sin confirmar.',
    fuente: '00_RUTAS.md',
    corte: '2026-09-26',
  },
  {
    id: 'cliente-siraitia',
    nombre: 'Siraitia',
    estado: 'pausado',
    nota: 'Cliente histórico en la fuente; la relación ya no está activa.',
    fuente: '00_RUTAS.md',
    corte: '2026-09-26',
  },
  {
    id: 'cliente-alma-mente',
    nombre: 'Alma_y_Mente',
    estado: 'pausado',
    nota: 'Cliente histórico en la fuente; la relación ya no está activa.',
    fuente: '00_RUTAS.md',
    corte: '2026-09-26',
  },
];

export const SERVICIOS = [
  {
    id: 'saas-ropa',
    nombre: 'SaaS Ropa',
    estado: 'en construcción',
    nota: 'Tienda online por suscripción para tiendas de ropa. Alcance y planes sin confirmar.',
    fuente: 'Manual de los bots de RR (oct 2026)',
    corte: '2026-10-24',
  },
  {
    id: 'saas-resto',
    nombre: 'SaaS Resto',
    estado: 'en construcción',
    nota: 'SaaS vertical para restaurantes, multi-sede. Alcance y planes sin confirmar.',
    fuente: 'Manual de los bots de RR (oct 2026)',
    corte: '2026-10-24',
  },
  {
    id: 'creadores',
    nombre: 'Creadores',
    estado: 'en construcción',
    nota: 'Infoproductos para creadores. Detalles sin confirmar.',
    fuente: 'Manual de los bots de RR (oct 2026)',
    corte: '2026-10-24',
  },
  {
    id: 'buen-puente',
    nombre: 'Buen Puente',
    estado: 'en desarrollo',
    nota: 'Producto interno tipo Airbnb; frontend en Railway.',
    fuente: '20_Empresa/proyectos.md',
    corte: '2026-10-14',
  },
  {
    id: 'desarrollo-a-medida',
    nombre: 'Desarrollo a la medida y servicios web',
    estado: 'activo',
    nota: 'Webs, productos digitales y pasarela de pago.',
    fuente: 'RR · 20_Empresa/identidad.md',
    corte: '2026-09-26',
  },
  {
    id: 'diagnostico-digital',
    nombre: 'Diagnóstico digital',
    estado: 'activo',
    nota: 'Revisión de marca, web, redes, SEO y GEO.',
    fuente: 'RR · 20_Empresa/identidad.md',
    corte: '2026-09-26',
  },
  {
    id: 'contenido-y-pauta',
    nombre: 'Contenido y pauta',
    estado: 'activo',
    nota: 'Video, grabaciones, modelos y pauta.',
    fuente: 'RR · 20_Empresa/identidad.md',
    corte: '2026-09-26',
  },
  {
    id: 'marca-y-redes',
    nombre: 'Marca y redes',
    estado: 'activo',
    nota: 'Estrategia, identidad, brand kit y calendario editorial.',
    fuente: 'RR · 20_Empresa/identidad.md',
    corte: '2026-09-26',
  },
  {
    id: 'otras-lineas',
    nombre: 'Otras líneas',
    estado: 'sin confirmar',
    nota: 'Líneas sin documentar todavía.',
    fuente: 'RR · Manual de los bots de RR (oct 2026)',
    corte: '2026-10-24',
  },
];
