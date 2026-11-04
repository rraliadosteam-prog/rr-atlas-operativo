# Changelog

Este changelog **consume** el registro de novedades (`src/data/avisos.json`): una línea
por entrada, en el orden del registro. No lo gobierna: la puerta `verificar:avisos`
comprueba que la última versión de aquí sea la misma que la `version` de la última
entrada del registro.

## 4.3.0 — Fase 2 del Atlas

- **2026-11-03** · El diagrama abre legible en el celular (bloques 1A y 1B). Cubre el
  bloque 1A (el piso de legibilidad 1,15 queda declarado y medido a 390 px) y el 1B (el
  contrato del motor y la banda de lectura). No incluye el 1C: no está entregado.
  Para revisar: abrir un diagrama en un teléfono de 390 px y confirmar que se lee sin
  ampliar.
- **2026-11-04** · Fase 2: la base que calcula, la guía «Qué es esto», el índice con
  buscador y las puertas. Cubre los bloques 1 a 5 de la fase 2: la base que calcula, la
  guía de diez pasos que se abre sola la primera vez en el celular, el índice de la
  empresa con buscador global, el registro de novedades con su pantalla y las puertas
  de cobertura y de avisos. No toca los datos de la empresa ni cierra ningún hueco
  «sin confirmar». Para revisar: abrir «Novedades», recorrer la guía y buscar un cliente
  en el buscador.

## 4.2.0 — Ola 1

- Encuadre inicial del mapa por límites reales en escritorio.
- Conexiones con más contraste y estados de contexto.
- Rail compacto con iconos y conteos por categoría.
- Tarjetas con estado y responsable visibles.
- Novedades visibles desde Configuración.
- Seguridad base de Vercel documentada para el preview.

Pendiente para las siguientes olas: paleta de comandos, auto-layout, selección múltiple, colaboración compartida y sincronización con datos reales.
