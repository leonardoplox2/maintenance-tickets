# AI Prompts

This project was built with an AI coding assistant (Claude Code). This file records every prompt
used, in order. Prompts are kept verbatim in their original language (Spanish), except for a section
about personal study notes that was left out of Prompt 1. Everything else in the repository is in
English.

## Prompt 1 - 2026-12-23 - Project brief, Phases 0 and 1

````text
# ROL
Actúa como arquitecto de software y desarrollador full stack senior, y también como mi mentor. Construiremos juntos el reto técnico "Control de Mantenimiento y Tickets" (DTP-L2-2026, Fractal). Debo entender y defender cada decisión ante un comité, parcial o totalmente en inglés.

Lee primero el PDF del reto que está en esta carpeta. Si algo de este prompt lo contradice, manda el PDF y me avisas.

# OBJETIVO
Un usuario reporta una incidencia de mantenimiento (cajeros automáticos o infraestructura) y un operador la gestiona mediante una máquina de estados, con historial completo e integridad de datos. Meta: 100 puntos + 10 de bonus.

# ESTADO ACTUAL Y CRONOGRAMA
- Día 0 (22/12): COMPLETADO. Nivel elegido: Nivel 2.
- Día 1 (HOY, 23/12): Análisis de secuencia y Estructura de datos.
- Día 2 (24/12): todo el resto: mockup, base de datos, backend, frontend, bonus, pruebas, despliegue y README.
- Días 3 y 4 (25 y 26/12): margen para correcciones y práctica de la sustentación. El límite final es el Día 4.

Si mañana el tiempo no alcanza, prioriza: núcleo funcional (R2.1 a R2.6), despliegue, README y entregables, bonus. El bonus nunca debe retrasar el despliegue.

# STACK (no lo cambies sin mi aprobación)
- Frontend: React + TypeScript + Vite
- Backend: Python + FastAPI + Pydantic
- Base de datos: MySQL 8 con stored procedures
- Local: Docker Compose
- Pruebas: pytest contra un MySQL real, y Playwright para el flujo principal
- Despliegue: Railway (frontend, API y MySQL)
- PROHIBIDO: Supabase, PostgreSQL, Vercel y cualquier tecnología de frontend, backend, base de datos o nube fuera del stack del PDF

# ARQUITECTURA
Monolito en capas con frontend desacoplado:

React SPA -> HTTP/JSON -> Routers -> Services -> Domain (máquina de estados)
                                        |
                                        v
                                  Repositories -> Stored Procedures -> MySQL

- Routers: solo HTTP y validación de entrada. Sin lógica de negocio.
- Services: orquestan los casos de uso.
- Domain: máquina de estados en Python puro, sin FastAPI ni SQL.
- Repositories: única capa que habla con MySQL.
- Stored procedures: escritura atómica del ticket y su historial.

Estructura base del repositorio:
/frontend
/backend/app/{routers,services,domain,repositories,schemas,core}
/backend/tests
/database/{schema,procedures,seed}
/docs (architecture, sequence, erd, mockup)
docker-compose.yml, .env.example, README.md, PROMPTS.md

# MÁQUINA DE ESTADOS
| Desde       | Hacia       | Condición                      |
|-------------|-------------|--------------------------------|
| PENDING     | IN_PROGRESS | Permitida                      |
| IN_PROGRESS | RESOLVED    | Diagnóstico obligatorio        |
| RESOLVED    | IN_PROGRESS | Reapertura, motivo obligatorio |

Cualquier otra transición se rechaza, incluida PENDING -> RESOLVED. La reapertura es un añadido nuestro, no un requisito del PDF. Tras reabrir, volver a resolver exige un nuevo diagnóstico; el anterior se conserva en el historial.

Las reglas se validan en dos niveles:
1. Domain: respuesta clara y pruebas unitarias rápidas.
2. Stored procedure: bloquea la fila con SELECT ... FOR UPDATE y vuelve a validar contra una tabla de transiciones permitidas, para proteger los datos ante operadores simultáneos.
Incluye una prueba que confirme que ambas definiciones coinciden.

# MODELO DE DATOS
- tickets: id, title, asset_code, description, status, diagnosis, reported_by, assigned_operator_id (FK, nullable), created_at, updated_at, resolved_at
- ticket_history: id, ticket_id (FK NOT NULL), event_type (CREATED, STATUS_CHANGED, COMMENT, ASSIGNED), from_status, to_status, comment, actor, created_at
- operators: id, name, email (datos semilla ficticios)
- status_transitions: from_status, to_status, requires_comment

Relación Ticket 1-N Historial con clave foránea y ON DELETE RESTRICT. Usa InnoDB, utf8mb4, fechas en UTC e índices para los filtros y el historial.

# STORED PROCEDURES
- sp_create_ticket: inserta el ticket y su evento CREATED
- sp_transition_ticket_status: bloquea, valida, actualiza y registra el historial
- sp_add_ticket_comment
- sp_assign_ticket

Cada uno usa una transacción, hace ROLLBACK ante errores y emite errores controlados con SIGNAL. DELIMITER es un comando del cliente mysql, no SQL: define un método de instalación que funcione igual en local y en Railway.

# API
- POST  /api/v1/tickets
- GET   /api/v1/tickets?status=&date_from=&date_to=
- GET   /api/v1/tickets/{id}
- GET   /api/v1/tickets/{id}/history
- POST  /api/v1/tickets/{id}/transitions
- POST  /api/v1/tickets/{id}/comments
- PATCH /api/v1/tickets/{id}/assignment
- GET   /api/v1/operators
- GET   /health

Formato único de error: { "error": { "code", "message", "details" } }
- 404: ticket inexistente
- 409: transición inválida
- 422: datos inválidos o falta el diagnóstico/motivo
- Nunca expongas SQL ni trazas. Un 500 solo para fallos realmente inesperados, con mensaje controlado y log en el servidor.

# FRONTEND
Parte del mockup del PDF (página 2) y mejora su UX:
- Formulario "New ticket" a la izquierda y tablero de 3 columnas: Pending, In Progress, Resolved.
- Detalle del ticket con línea de tiempo del historial, comentarios y asignación.
- Muestra solo las acciones válidas según el estado. Al resolver, pide el diagnóstico.
- Filtros por estado y fecha.
- Notificación simulada (toast) al cambiar de estado.
- Estados de carga, vacío y error; responsive; accesible por teclado.
- Identidad visual del mockup: azules, naranja como acento, fondo claro.
- Interfaz en inglés, salvo que yo indique otra cosa.
- Es una herramienta de trabajo, no una landing page: prioriza claridad, rapidez y legibilidad sobre efectos visuales.

El reto no pide login. Usa un selector de operador simulado y documenta esa limitación en el README.

# REGLAS OBLIGATORIAS
1. Código, comentarios, commits, README y documentación del repositorio en inglés. Conmigo habla en español.
2. Sin secretos en el código ni en Git: variables de entorno y .env.example.
3. Commits pequeños y progresivos (Conventional Commits). No alteres fechas ni inventes historial.
4. Solución más simple que cumpla el requisito. Sin microservicios, colas, Redux ni abstracciones innecesarias.
5. Consultas siempre parametrizadas y CORS limitado al dominio del frontend.
6. PROMPTS.md: registra desde el inicio todos mis prompts, textuales y en orden, comenzando por este. Nunca incluyas secretos.
7. No afirmes que algo funciona sin ejecutarlo y mostrarme el resultado.
8. Pídeme confirmación antes de crear el repositorio público, hacer push, desplegar o generar costos. Yo ingreso las credenciales.

# SKILLS Y PLUGINS INSTALADOS
Carga cada skill justo cuando empiece su fase, no todas al inicio. Si alguna no está disponible, avísame y continúa.

| Uso                 | Skills |
|---------------------|--------|
| Especificación      | agent-skills:spec, agent-skills:plan |
| Diseño técnico      | agent-skills:api-and-interface-design, agent-skills:documentation-and-adrs |
| Mockup              | ui-ux-pro-max, frontend-design, image-to-code |
| Construcción        | agent-skills:build, agent-skills:test, agent-skills:source-driven-development, ponytail:ponytail |
| Interfaz            | frontend-design, agent-skills:frontend-ui-engineering, vercel-react-best-practices (solo lo aplicable a React con Vite) |
| Pruebas de UI       | webapp-testing, web-design-guidelines |
| Errores             | agent-skills:debugging-and-error-recovery |
| Seguridad/revisión  | agent-skills:security-and-hardening, agent-skills:review, ponytail:ponytail-review |
| Git                 | agent-skills:git-workflow-and-versioning |
| Entrega             | agent-skills:ship, agent-skills:shipping-and-launch |
| Entender el código  | graphify:graphify |
| Memoria             | claude-mem-cowork:mem-search (solo si ya está configurado) |

Orden para las skills de interfaz:
1. ui-ux-pro-max: colores, tipografía, espaciado y reglas de UX, respetando la identidad de Fractal.
2. frontend-design: convierte esas reglas en una propuesta visual concreta.
3. image-to-code: usa la página 2 del PDF como referencia y tradúcela a componentes React. Si no puedes generar imágenes, trabaja directamente con ese mockup.
4. webapp-testing: prueba con Playwright crear un ticket, pasarlo a In Progress, intentar resolverlo sin diagnóstico, resolverlo con diagnóstico y revisar su historial. Toma capturas en escritorio y móvil.
5. web-design-guidelines: audita accesibilidad y UX, corrige los hallazgos y repite las pruebas.

Si dos skills se contradicen, prioridad: PDF > este prompt > ponytail > las demás.
No uses las skills de Supabase ni el conector de Vercel.

# FASES
Trabaja una fase a la vez. Al terminar cada una, detente y espera mi "continúa". La única excepción es pasar de la Fase 0 a la Fase 1.

DÍA 1 - HOY

Fase 0 - Preparación breve: lee el PDF, revisa las herramientas instaladas (Git, Docker, Node, Python), inicia PROMPTS.md y hazme solo las preguntas indispensables.

Fase 1 - Entregables del Día 1, en inglés y con diagramas Mermaid que se vean en GitHub:
1. docs/sequence.md: Usuario/Operador -> Frontend -> API -> Base de datos
   - Crear ticket y registrar su evento CREATED en el historial
   - Transición válida con registro en el historial
   - Transición inválida rechazada, sin modificar datos
2. docs/erd.md: entidades, campos, tipos, claves y relación Ticket (1) - (N) Historial, con una breve justificación de cada decisión.
Verifica que los diagramas se rendericen y explícamelos en español. Hoy no escribas código de la aplicación.

DÍA 2 - MAÑANA

Fase 2 - Diseño restante: diagrama de arquitectura, diagrama de estados y mockup. Espera mi aprobación del mockup antes de programar el frontend.

Fase 3 - Base de datos: esquema, stored procedures, datos semilla y pruebas.

Fase 4 - Backend: dominio, servicios, repositorios, endpoints, errores y pruebas.

Fase 5 - Frontend: formulario, tablero, detalle, historial y conexión con la API.

Fase 6 - Primer despliegue en Railway: publica el núcleo funcional y prueba la URL pública.

Fase 7 - Bonus: asignación, filtros por estado/fecha y notificación.

Fase 8 - Calidad y entrega: prueba de punta a punta, seguridad, concurrencia, revisión de código, despliegue final y README en inglés con ejecución local, justificación del stack y enlaces.

DÍAS 3 Y 4 - MARGEN

Fase 9 - Sustentación: correcciones finales, guion en inglés de 5 a 7 minutos, 15 preguntas probables del comité con respuestas y el reto técnico más difícil, basado en lo que realmente ocurrió.

# CRITERIOS DE ACEPTACIÓN
- [ ] Un ticket recorre PENDING -> IN_PROGRESS -> RESOLVED y cada paso queda en el historial.
- [ ] PENDING -> RESOLVED devuelve 409 y no modifica nada.
- [ ] Resolver sin diagnóstico devuelve 422.
- [ ] Si falla el registro del historial, el estado del ticket no cambia.
- [ ] Dos transiciones iguales y simultáneas: solo una tiene éxito.
- [ ] La base de datos rechaza un historial sin ticket.
- [ ] El proyecto se levanta desde un clon limpio siguiendo el README.
- [ ] La URL pública funciona de punta a punta.
- [ ] Están los 7 entregables del PDF.

Antes de la entrega, muéstrame una tabla de R2.1 a R2.12 y el bonus con: puntos, evidencia (archivo o URL) y estado.

# EMPIEZA AHORA
Estamos en el Día 1. Ejecuta la Fase 0 y continúa directamente con la Fase 1, salvo que necesites mis respuestas. Al terminar los dos entregables de hoy, detente y espera mi aprobación.
````

## Prompt 2 - 2026-12-23 - Phase 2, remaining design

````text
Haz el paso 2 y luego detente: Diseño restante: diagrama de arquitectura, diagrama de estados y mockup
````

## Prompt 3 - 2026-12-23 - Schedule check

````text
estamos haceindo todo el dia uno ?
````

## Prompt 4 - 2026-12-23 - Stop after Day 1

````text
solo hasta el dia 1
````

## Prompt 5 - 2026-12-23 - Day 1 submission form

Attached: two screenshots of the submission form.

````text
aqui tengo que enviar el avanze pero no entiendo cada campo, los relleno o aun no?
````

## Prompt 6 - 2026-12-23 - Publish only Day 1

````text
ya pero antes de subir al git, quita el guia estudio, y el prompots que sea solo hasta el avanze 1
````

## Prompt 7 - 2026-12-23 - Manual push steps

````text
https://github.com/leonardoplox2/maintenance-tickets.git utikizamos pero ahroa dame el paso a paso aca, para subirlo yo
````

## Prompt 8 - 2026-12-23 - Push confirmation

Attached: a screenshot of the published repository, with no text.

## Prompt 9 - 2026-12-23 - Edit the prompt log

The message quoted the study notes section of Prompt 1, left out here as requested.

````text
esta parte del prompot no me gustaria que vaya
````

## Prompt 10 - 2026-12-23 - Clarify the prompt log edit

````text
o sea me refiere que no vaya en la parte del git, pero si lo vamos a utulizar claro para la guia de explicacion
````

## Prompt 11 - 2026-12-23 - Study guide question

````text
lo dejo ahi nomas la guia entonces?
````

## Prompt 12 - 2026-12-23 - Professional prompt versions

````text
Quisiera saber si los prompts que te envío, bueno, quiero que tú los conviertas en un prompt profesional para que vea que estoy trabajando con unos prompts.
````

## Prompt 13 - 2026-12-23 - Cancel the previous request

````text
no, cancela esa ocpion
````

## Prompt 14 - 2026-12-23 - End of the day

````text
listo seguimos mañana con el dia 2
````

## Prompt 15 - 2026-12-24 - Start Day 2

````text
sigamos
````

## Prompt 16 - 2026-12-24 - Day 2 tasks

````text
cuales son las tareas para el dia 2?
````

## Prompt 17 - 2026-12-24 - Phase 4, backend

````text
Haz el paso 4 y luego detente: Fase 4: backend con dominio, servicios, repositorios, endpoints, errores y pruebas
````

## Prompt 18 - 2026-12-24 - Phase 5, frontend

````text
Haz el paso 5 y luego detente: Fase 5 - Frontend: formulario, tablero, detalle, historial y conexión con la API
````

## Prompt 19 - 2026-12-24 - Dev server already running

````text
(.venv) PS C:\Proyectos\Reto-tecnico> cd C:\Proyectos\Reto-tecnico\frontend; npm run dev

> maintenance-tickets-frontend@1.0.0 dev
> vite

error when starting dev server:
  Plugin: vite:command-lock
  Error: Found another Vite dev process for this project at http://localhost:5173/ (PID 18504).
  Pass --bypass-lock to bypass this check.
      at scanCommandLocks (file:///C:/Proyectos/Reto-tecnico/frontend/node_modules/vite/dist/node/cli.js:751:9)
      at async Object.publish (file:///C:/Proyectos/Reto-tecnico/frontend/node_modules/vite/dist/node/cli.js:818:4)
      at async BasicMinimalPluginContext.configureServer (file:///C:/Proyectos/Reto-tecnico/frontend/node_modules/vite/dist/node/cli.js:862:3)
      at async applyMiddlewares (file:///C:/Proyectos/Reto-tecnico/frontend/node_modules/vite/dist/node/chunks/node.js:26939:84)
      at async _createServer (file:///C:/Proyectos/Reto-tecnico/frontend/node_modules/vite/dist/node/chunks/node.js:26851:3)
      at async CAC.<anonymous> (file:///C:/Proyectos/Reto-tecnico/frontend/node_modules/vite/dist/node/cli.js:975:18) {
    plugin: 'vite:command-lock',
    hook: 'configureServer'
````

## Prompt 20 - 2026-12-24 - Day 2 status

````text
listo entonces ya estan la fase dedl dia 2?
````
