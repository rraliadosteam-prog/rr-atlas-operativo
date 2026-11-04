# RR Atlas · Producto

## Para quién

Equipo de RR Aliados: Dirección, Comercial, Operaciones y Talento.

## Para qué

El Atlas es el mapa de los procesos de RR: qué se hace, quién lo hace y de dónde sale cada dato. No es el sistema donde RR cobra ni agenda.

Es un mapa navegable de cómo funciona la empresa, no un sistema transaccional.

## Tono

Directo, honesto y operativo. Cada dato dice de dónde sale (la **fuente**) y hasta qué fecha se comprobó (el **corte**), y trae su estado. Los valores del store v5 son `válido`, `borrador`, `con deuda`, `solo texto`, `no existe`, `en pausa` y `sin confirmar` (`ESTADOS_PROCESO`, `src/core/model.mjs`); en pantalla se ven con su etiqueta: «Diagrama válido», «Diagrama en borrador», «Diagrama con deuda pendiente», «Solo texto (sin diagrama)», «No hay diagrama», «En pausa» y «Sin confirmar» (`ESTADOS_VISIBLES`).

## Principios

1. Nada se presenta como verdad sin responsable y fecha.
2. La fuente documental del Atlas es la bóveda de RR; el Atlas enlaza, no copia.
3. Todo flujo importante debe ser operable con teclado.
4. El dominio no depende de la UI ni de la base de datos.
5. El sistema debe mantenerse útil con 1.000 nodos.
6. Lo que no está documentado se dice **«Sin documentar»**: no se rellena ni se disimula.

## Fase actual

La app viva es la **SPA en JavaScript**: `index.html` + módulos ES nativos bajo `src/`, con `bpmn-js` para los diagramas. Los datos viven en `src/data/base/*.json` (esquema v5) y los cambios de cada equipo en el navegador.

El workspace Rust queda **archivado** hasta la paridad de Fase 2. No se activan autenticación, backend, Drive ni colaboración.

## Anti-referencias

- Dashboards genéricos con tarjetas idénticas.
- Degradados decorativos sin función.
- Texto gris sin contraste.
- Microanimaciones que dificultan el trabajo.
