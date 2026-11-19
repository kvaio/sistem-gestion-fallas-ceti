# Sistema de Gestión de Fallas CETI

Plataforma web para administrar usuarios, convenios empresariales y tarifas de un negocio de servicios técnicos. El Sprint 1 incluye autenticación, autorización, auditoría y portal B2B de solo lectura. El flujo de equipos y órdenes se conserva en el esquema para Sprint 2; no está expuesto como funcionalidad terminada.

## Stack

- React 19 + Vite 8.
- Node.js 24 + Express 5, JavaScript.
- PostgreSQL 17, Prisma 7.10.1 con adaptador `pg`.
- API REST bajo `/api/v1`.
- Argon2id, JWT de acceso de 15 minutos y refresh opaco rotativo en cookie HttpOnly.

## Roles

Los valores persistidos son `ADMIN`, `GERENTE`, `TECNICO`, `RECEPCIONISTA` y `CLIENTE_B2B` (técnico, recepción y cliente empresarial). Solo ADMIN administra usuarios. ADMIN y GERENTE administran convenios y tarifas. CLIENTE_B2B consulta únicamente su convenio y tarifas activas vigentes. La API valida todos los permisos y el alcance multiempresa.

## Requisitos y configuración

Usa Node.js 24, npm, PostgreSQL y las variables locales existentes. No compartas ni copies secretos a Git. Las plantillas seguras están en `backend/.env.example` y `frontend/.env.example`; crea el archivo privado correspondiente si aún no existe y complétalo localmente.

Variables de backend:

- `DATABASE_URL`: conexión PostgreSQL del proyecto.
- `JWT_SECRET`: secreto aleatorio de al menos 32 bytes; la aplicación rechaza placeholders y valores débiles.
- `PORT`: opcional, predeterminado `3001`.
- `CORS_ORIGINS`: lista separada por comas de orígenes exactos permitidos. En desarrollo, el valor predeterminado es `http://localhost:5173`.
- `NODE_ENV`: `development`, `test` o `production`.
- `JWT_ISSUER` y `JWT_AUDIENCE`: opcionales, tienen valores de desarrollo predeterminados.

La aplicación carga `backend/.env`; Prisma CLI carga el mismo archivo mediante `backend/prisma.config.ts`. No se debe imprimir el contenido del archivo.

## Instalar y ejecutar

```powershell
cd backend
npm ci
npx prisma migrate status
npm run prisma:generate
npm run dev
```

En otra terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Direcciones locales previstas: frontend `http://localhost:5173`, API `http://localhost:3001` y health check `http://localhost:3001/api/health`. El frontend permite definir `VITE_API_URL`; su valor base predeterminado es `http://localhost:3001/api`.

Para crear el primer administrador, ejecuta `cd backend; npm run auth:bootstrap-admin` en una terminal interactiva. El procedimiento solo funciona cuando no hay usuarios, pide la contraseña sin eco, la valida y persiste únicamente el hash Argon2id. No existe una contraseña predeterminada. No ejecutes este comando en una base ya inicializada.

## API principal

Las respuestas exitosas usan `{ "success": true, "data": ... }`; los errores usan `{ "success": false, "error": { "code", "message", "requestId" } }`.

| Grupo | Rutas | Permisos |
|---|---|---|
| Auth | `POST /api/v1/auth/login`, `/refresh`, `/logout`; `GET /me`; `PATCH /password` | Login público con origen válido; sesión para las demás |
| Usuarios | `GET/POST /api/v1/users`, `GET/PATCH /:id`, `PATCH /:id/status` | ADMIN |
| Convenios | `GET/POST /api/v1/convenios`, `GET/PATCH /:id`, `PATCH /:id/status`, `GET /me` | ADMIN/GERENTE; B2B solo `/me` y recursos propios |
| Tarifas | `GET/POST /api/v1/tarifas`, `GET/PATCH /:id`, `PATCH /:id/status` | ADMIN/GERENTE; B2B lectura de tarifas vigentes propias |
| Auditoría | `GET /api/v1/auditoria` | ADMIN/GERENTE |

Los cambios comerciales de una tarifa crean una versión con vigencia nueva; no reescriben el registro histórico. La modalidad es precio fijo en MXN o descuento porcentual. La tarifa específica sustituye al descuento general. El cálculo de comisión, impuestos y materiales se aplicará cuando se implemente el módulo de órdenes de Sprint 2.

## Migraciones y pruebas

Las migraciones están en `backend/prisma/migrations`. La base local existente ya contiene las migraciones `20261105082138_init`, `20261105101122_sprint1_auth_sessions` y `20261106061405_sprint1_tarifa_status`. Para una base nueva, configura primero la conexión y aplica las migraciones versionadas con `npx prisma migrate deploy`; no uses `db push` ni `migrate reset`.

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

Las pruebas unitarias usan dobles de Prisma y no modifican PostgreSQL. `npm run lint` del backend verifica sintaxis JavaScript; no sustituye pruebas de integración. Aún se debe configurar una base aislada para pruebas HTTP/integración contra PostgreSQL.

## Documentación

Consulta [docs/DISEÑO_TECNICO_SPRINT_1.md](docs/DISEÑO_TECNICO_SPRINT_1.md) para el modelo, permisos, seguridad, API, pruebas, estado y límites del Sprint 1. El documento local privado `docs/CONTEXTO_GPT_DESKTOP.md`, si existe, no forma parte de la documentación versionada.
