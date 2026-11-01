/* Etiquetas genéricas del catálogo: lo único que puede viajar al build público.
   Los nombres reales viven en legacy-atlas/datos.json y sólo se copian al dist
   con `node scripts/build.mjs --local`. */

export const GENERIC_CATALOG = {
  areas: [
    { id: 'area-estrategia', nombre: 'Área Estrategia', grupo: 'empresa', documentos: 0, carpetas: 0 },
    { id: 'area-comercial', nombre: 'Área Comercial', grupo: 'empresa', documentos: 0, carpetas: 0 },
    { id: 'area-desarrollo', nombre: 'Área Desarrollo', grupo: 'empresa', documentos: 0, carpetas: 0 },
    { id: 'area-produccion', nombre: 'Área Producción', grupo: 'empresa', documentos: 0, carpetas: 0 },
    { id: 'area-finanzas', nombre: 'Área Finanzas', grupo: 'empresa', documentos: 0, carpetas: 0 },
    { id: 'area-gobierno', nombre: 'Área Gobierno', grupo: 'empresa', documentos: 0, carpetas: 0 },
    { id: 'area-talento', nombre: 'Área Talento', grupo: 'empresa', documentos: 0, carpetas: 0 },
    { id: 'area-legal', nombre: 'Área Legal', grupo: 'empresa', documentos: 0, carpetas: 0 },
  ],
  clientes: [
    { id: 'cliente-activo', nombre: 'Cliente activo', estado: 'activo', area: 'clientes', documentos: 0, carpetas: 0 },
    { id: 'cliente-prospecto', nombre: 'Cliente prospecto', estado: 'prospecto', area: 'clientes', documentos: 0, carpetas: 0 },
    { id: 'cliente-entregado', nombre: 'Cliente entregado', estado: 'entregado', area: 'clientes', documentos: 0, carpetas: 0 },
    { id: 'cliente-archivo', nombre: 'Cliente en archivo', estado: 'archivo', area: 'clientes', documentos: 0, carpetas: 0 },
  ],
  procesos: [
    { id: 'proceso-captacion', titulo: 'Cómo entra un cliente', area: 'comercial', nodos_total: 0, conexiones_total: 0 },
    { id: 'proceso-entrega', titulo: 'Cómo se entrega', area: 'produccion', nodos_total: 0, conexiones_total: 0 },
    { id: 'proceso-cobro', titulo: 'Cómo se cobra', area: 'finanzas', nodos_total: 0, conexiones_total: 0 },
    { id: 'proceso-soporte', titulo: 'Cómo se soporta', area: 'clientes', nodos_total: 0, conexiones_total: 0 },
  ],
  esquemas: [
    { id: 'esquema-areas', nombre: 'Mapa de áreas', area: 'gobierno', vistas: [], variantes: [] },
    { id: 'esquema-procesos', nombre: 'Mapa de procesos', area: 'gobierno', vistas: [], variantes: [] },
  ],
};
