# Sprint 1 — diseño y estado implementado

**Estado:** implementado en código y migrado a la base local `gestion_fallas` de este proyecto. La migración aditiva más reciente agrega el estado de las tarifas. Las pruebas HTTP/integrales con una base aislada todavía son pendientes.

## 1. Arquitectura

React/Vite consume Express mediante REST bajo `/api/v1`. Los módulos backend separan rutas, validación Zod y servicios de negocio. Prisma 7 se conecta con `@prisma/adapter-pg`. `app.js` aplica Helmet, CORS de lista explícita, límites JSON, request ID y errores HTTP uniformes. `env.js` carga `backend/.env`, valida PostgreSQL, secreto JWT, puerto y orígenes sin imprimir los valores sensibles.

Módulos: `auth`, `users`, `convenios`, `tarifas`, `auditoria`. La interfaz usa token de acceso solo en memoria; el refresh token se envía en cookie `HttpOnly`. Los roles y alcances se comprueban en backend.

## 2. Roles y permisos efectivos

| Función | ADMIN | GERENTE | TECNICO | RECEPCIONISTA | CLIENTE_B2B |
|---|---:|---:|---:|---:|---:|
| Login, refresh, logout y perfil propio | Sí | Sí | Sí | Sí | Sí |
| Cambio de contraseña propia | Sí | Sí | Sí | Sí | Sí |
| Listar/consultar/crear/editar/activar usuarios | Sí | No | No | No | No |
| Asignar roles y convenio a usuario | Sí | No | No | No | No |
| Gestionar convenios | Sí | Sí | No | No | No |
| Gestionar tarifas | Sí | Sí | No | No | No |
| Consultar su convenio y tarifas vigentes | Sí | Sí | No | No | Solo convenio asociado |
| Consultar auditoría | Sí | Sí | No | No | No |
| Operar equipos y órdenes | Sprint 2 | Sprint 2 | Sprint 2 | Sprint 2 | Sprint 2 |

La base y API conservan nombres de rol ya existentes (`TECNICO`, `RECEPCIONISTA`, `CLIENTE_B2B`). Estos corresponden a las etiquetas Technician, Receptionist y B2B Client. ADMIN es el único rol que administra usuarios en esta entrega. Las bajas son lógicas. Se protege la última cuenta ADMIN activa y se impide la auto desactivación/cambio de rol propio.

## 3. Autenticación y sesiones

1. `POST /auth/login` valida email y contraseña, aplica rate limit por IP y responde con error genérico ante cuenta inexistente, contraseña incorrecta o cuenta inactiva.
2. Las contraseñas se almacenan como Argon2id. Nunca se devuelve el hash.
3. Se emite un JWT HS256 de 15 minutos con `sub`, rol, `iss`, `aud`, `iat`, `exp`, `jti` y referencia de sesión. El middleware verifica firma/claims, sesión persistida, expiración, estado y rol actuales del usuario.
4. Refresh es un token aleatorio opaco; solo se persiste SHA-256 hexadecimal en `Sesion`. Se rota de forma transaccional. El uso de un predecessor revocado revoca la familia completa. En conflictos concurrentes se aplica la misma revocación.
5. La cookie refresh es `HttpOnly`, `SameSite=Lax`, `Secure` en producción. Las operaciones con cookie exigen origen permitido y CSRF double-submit firmado.
6. Logout revoca la familia. Cambio de contraseña y desactivación de usuario revocan sus sesiones. El JWT de acceso se invalida inmediatamente si la sesión referenciada está revocada.
7. `GET /auth/me` devuelve el perfil público autenticado. No se guarda token en `localStorage` ni `sessionStorage`.

El alta de ADMIN se realiza mediante `npm run auth:bootstrap-admin`: requiere terminal interactiva, base sin usuarios, contraseña oculta y sin credenciales predeterminadas.

## 4. Modelo Prisma y migraciones

El esquema mantiene los modelos base de `Usuario`, `Convenio`, `Equipo`, `OrdenServicio` y `BitacoraOrden`, y añade/usa `Sesion`, `TarifaConvenio` y `AuditoriaCambio`. Los nombres y columnas reflejan la estructura existente en la base local.

- **Usuario:** email único, rol, activo, hash de contraseña, convenio opcional y relaciones con sesiones, tarifas creadas y auditoría.
- **Sesion:** usuario, familia, hash único SHA-256, creación/expiración/revocación/uso, `reemplazoDeId` único y FK de rotación autoreferenciada.
- **Convenio:** identidad empresarial, RFC único opcional, contacto, descuento y comisión generales con `Decimal(5,2)`, condiciones y estado lógico.
- **TarifaConvenio:** convenio, clave de servicio, `PRECIO_FIJO` o `DESCUENTO_PORCENTUAL`, valor `Decimal(12,2)`, moneda MXN, estado, vigencia y usuario creador. El periodo es excluyente para evitar solapamiento por convenio/servicio en PostgreSQL.
- **AuditoriaCambio:** actor nullable solo para evento automático identificado, entidad/ID/operación/fecha, valores JSON anteriores y nuevos y request ID.
- **OrdenServicio:** conserva columnas preparadas para snapshots comerciales y FK a convenio/tarifa aplicados. No se implementa aún el flujo de órdenes ni fórmulas finales.

Migraciones versionadas:

1. `20261105082138_init` — esquema inicial.
2. `20261105101122_sprint1_auth_sessions` — autenticación, sesiones, tarifas, auditoría y snapshots. Se recuperó el SQL versionado exactamente con el checksum registrado en la base local.
3. `20261106061405_sprint1_tarifa_status` — agrega `TarifaConvenio.activo` con default true e índice por convenio/estado.

Las dos migraciones Sprint 1 fueron aplicadas a la conexión verificada del proyecto, `localhost:5434/gestion_fallas`. `prisma migrate status` informa que el esquema está al día. No se eliminaron tablas/datos ni se ejecutó `db push` o `migrate reset`.

## 5. Reglas comerciales

- Los porcentajes de convenio están limitados a 0–100 con hasta dos decimales. El importe usa Decimal; moneda inicial MXN.
- Una tarifa específica por servicio reemplaza el descuento general, nunca se acumula automáticamente.
- Una tarifa tiene una sola modalidad: precio fijo o descuento porcentual.
- Las tarifas son versionadas: actualizar condiciones cierra el periodo anterior y crea una fila sucesora. Los solapamientos se rechazan en PostgreSQL.
- El portal B2B solo devuelve el convenio autenticado y sus tarifas activas y vigentes; no confía en `convenioId` enviado por el navegador.
- La comisión acordada para Sprint 2 se calculará sobre servicio neto descontado y excluirá refacciones/materiales. El importe, porcentaje, moneda, tarifa y reglas aplicados deberán quedar en snapshot por orden; cambios futuros no mutan órdenes históricas.
- Tipos de servicio, precios de lista, catálogo de materiales e impuestos pertenecen a Sprint 2; no se inventaron catálogos comerciales.

## 6. Contratos REST

Todas las respuestas satisfacen `{success,data}` o `{success:false,error:{code,message,requestId}}`. Listas incluyen `pagination` con `page`, `pageSize`, `total`, `totalPages`. Entradas de mutación usan esquemas estrictos y rechazan campos desconocidos.

| Endpoint | Uso | Permiso |
|---|---|---|
| `POST /api/v1/auth/login` | Iniciar sesión | Público con Origin permitido |
| `POST /api/v1/auth/refresh` | Rotar sesión | Cookie + CSRF + Origin |
| `POST /api/v1/auth/logout` | Revocar sesión | Cookie + CSRF + Origin |
| `GET /api/v1/auth/me` | Perfil actual | Autenticado |
| `PATCH /api/v1/auth/password` | Cambiar contraseña y revocar sesiones | Autenticado + CSRF + Origin |
| `GET /api/v1/users?page&pageSize&q&rol&activo` | Listar usuarios | ADMIN |
| `GET /api/v1/users/:id` | Consultar usuario | ADMIN |
| `POST /api/v1/users` | Crear usuario | ADMIN + CSRF |
| `PATCH /api/v1/users/:id` | Editar datos/rol/convenio/contraseña | ADMIN + CSRF |
| `PATCH /api/v1/users/:id/status` | Baja lógica/reactivación | ADMIN + CSRF |
| `GET /api/v1/convenios?page&pageSize&q&activo` | Listar convenios | ADMIN/GERENTE; B2B restringido a su registro |
| `GET /api/v1/convenios/me` | Convenio asociado | CLIENTE_B2B |
| `GET /api/v1/convenios/:id` | Consultar convenio | ADMIN/GERENTE o convenio propio |
| `POST /api/v1/convenios` | Crear | ADMIN/GERENTE + CSRF |
| `PATCH /api/v1/convenios/:id` | Editar datos definidos por Prisma | ADMIN/GERENTE + CSRF |
| `PATCH /api/v1/convenios/:id/status` | Activar/desactivar | ADMIN/GERENTE + CSRF |
| `GET /api/v1/convenios/:id/tarifas` | Tarifas de convenio | Admin/gerencia o B2B propio |
| `GET /api/v1/tarifas?page&pageSize&q&convenioId&modalidad&activo` | Listar tarifas | ADMIN/GERENTE; B2B ignora ámbito enviado y filtra su convenio |
| `GET /api/v1/tarifas/:id` | Consultar tarifa | ADMIN/GERENTE o propia vigente |
| `POST /api/v1/tarifas` | Crear tarifa | ADMIN/GERENTE + CSRF |
| `PATCH /api/v1/tarifas/:id` | Crear versión comercial | ADMIN/GERENTE + CSRF |
| `PATCH /api/v1/tarifas/:id/status` | Activar/desactivar | ADMIN/GERENTE + CSRF |
| `GET /api/v1/auditoria?page&pageSize&entidad&entidadId&operacion` | Consultar historial | ADMIN/GERENTE |

## 7. Estructura relevante

```text
backend/src/config/                 env, Prisma y CORS
backend/src/middlewares/            auth, validación, errores y request ID
backend/src/modules/auth/           sesión, JWT, Argon2id y CSRF
backend/src/modules/users/          CRUD y permisos
backend/src/modules/convenios/      gestión B2B
backend/src/modules/tarifas/        tarifas y versionado
backend/src/modules/auditoria/      sanitización y consulta
backend/prisma/migrations/          historial SQL versionado
backend/test/                       pruebas unitarias node:test
frontend/src/api.js                 cliente REST con access token en memoria
frontend/src/App.jsx                login, panel y vistas por rol
```

## 8. Seguridad aplicada

- Validación central de entorno, secret JWT mínimo de 32 bytes y rechazo de placeholders.
- Allowlist CORS exacta con credenciales, Helmet, límite de JSON 100 KB y rate limit de login.
- Esquemas Zod estrictos y errores uniformes con request ID; logs HTTP omiten query strings.
- Sesiones/token verificados en backend en cada operación; rol vigente consultado desde la base.
- Revocación por logout, cambio de contraseña y desactivación.
- Mutaciones browser protegidas por CSRF y Origin.
- Respuestas públicas seleccionan campos; auditoría elimina keys de contraseña, token, secreto, hash, cookie y autorización.
- Convenio B2B derivado de la sesión en consultas. El cliente no puede seleccionar otro tenant por ID.
- No se almacena JWT ni refresh en almacenamiento web persistente.

## 9. Pruebas y verificación

`backend/test/sprint1.test.js` valida login, errores genéricos/inactivo, hash de refresh, rotación/replay, logout, restricciones de usuario y último ADMIN, auditoría sanitizada, convenios ADMIN/GERENTE, aislamiento de tarifas B2B, CSRF, validaciones y JWT inválido/expirado. Usa doubles de Prisma, no altera la base local.

Comandos disponibles:

```powershell
cd backend
npm test
npm run lint
npx prisma validate
npx prisma migrate status
```

```powershell
cd frontend
npm run lint
npm run build
```

Las pruebas de HTTP/DB contra una base aislada y una prueba manual por rol siguen pendientes. El lint backend valida sintaxis Node, no aplica reglas estilísticas.

## 10. Interfaz

- Login con mensajes genéricos y recuperación de sesión mediante refresh.
- Dashboard autenticado con navegación según rol, perfil/resumen y logout.
- Usuarios: búsqueda, paginación, alta/edición, roles y estado (ADMIN).
- Convenios: búsqueda, paginación, alta/edición, estado y condiciones (ADMIN/GERENTE).
- Tarifas: creación, versionado, activación/desactivación y consulta; B2B solo ve las activas vigentes propias.
- Portal B2B: datos del convenio autenticado.
- Auditoría: historial paginado con valores anteriores/nuevos (ADMIN/GERENTE).
- Las interfaces de equipos y órdenes no están incluidas en Sprint 1.

## 11. Estado por etapa

| Etapa | Estado |
|---|---|
| Auditoría inicial del checkout | Hecha; se confirmó que código funcional previo no estaba en la rama local |
| Revisión y migración incremental de datos | Hecha; esquema validado y migraciones aplicadas a la base esperada |
| Autenticación/sesiones | Implementada; pruebas unitarias agregadas |
| Usuarios y roles | Implementados; solo ADMIN administra cuentas en la política efectiva |
| Convenios | Implementados con auditoría |
| Tarifas preferenciales | Implementadas con versionado, integridad temporal y alcance B2B |
| Auditoría | Registro transaccional de mutaciones y consulta por ADMIN/GERENTE |
| Frontend integrado | Implementado con vistas conectadas al API |
| Validación final | En curso; revisar los resultados de las pruebas/build del checkout actual antes de declarar cierre |

## 12. Riesgos y pendientes reales

- Antes de desplegar deben definirse orígenes `CORS_ORIGINS`, HTTPS y almacenamiento/rotación de `JWT_SECRET` de producción.
- Falta una base de datos aislada para pruebas de integración y un recorrido manual con cuentas de cada rol.
- No existe endpoint de invitación/restablecimiento de contraseña ni administración por GERENTE; se requeriría decisión de producto.
- No se captura aún vigencia general del convenio porque el modelo existente no contiene ese campo.
- La interfaz de tarifa representa `claveServicio` como texto. Catálogo y precio de lista se decidirán en Sprint 2.
- El cálculo de comisión no se ejecuta en este sprint porque falta el precio/catálogo y la orden editable; solo se preservan columnas snapshot y reglas acordadas.
- El portal B2B es de consulta del convenio/tarifas; equipos y órdenes se implementan en Sprint 2.

## 13. Sprint 2

Se conservaron `Equipo`, `OrdenServicio` y `BitacoraOrden`, relaciones de usuario/convenio y columnas snapshot comerciales. Sprint 2 podrá incorporar recepción → diagnóstico → reparación → control de calidad → entrega, líneas de servicio/materiales, precios de lista y cálculo de comisión sin reescribir el historial de convenios/tarifas.
