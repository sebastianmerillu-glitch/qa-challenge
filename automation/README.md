# Automatización — mac capital (Finance Tracker)

Suite de pruebas E2E con **Playwright** (Opción A - Automatización Frontend) para
`https://trackerapp.maccapital.io/`, como parte del QA Technical Challenge.

## Qué cubre

| Archivo | Cubre | Requiere cuenta verificada |
|---|---|---|
| `tests/auth.spec.js` | Carga de login, validaciones de login y de registro (contraseñas no coincidentes, contraseña corta, checkbox de T&C, mensaje de error obsoleto — Hallazgo #4 del bug report) | No |
| `tests/transactions.spec.js` | Alta de transacción: Gasto, Transferencia, validaciones de campos vacíos / monto negativo / monto 0 (regresión del Hallazgo #5), exclusión de la cuenta origen en el selector de destino | Sí |
| `tests/api/transactions.api.spec.js` | Opción B (API): `POST /api/transactions` — camino feliz de los 3 tipos (Gasto/Ingreso/Transferencia) y validaciones negativas (monto 0, monto negativo, cuenta inexistente), directamente contra la API | Sí |

Los tests de `transactions.spec.js` mapean directamente a los casos de
`test-cases/test-cases.md` (TC-01, TC-03, TC-04, TC-05, TC-06, TC-07).

## Requisitos previos

- Node.js 18 o superior
- Una cuenta en mac capital **ya verificada por email** (necesaria solo para
  `transactions.spec.js`, ya que el flujo de verificación depende de un correo real
  y no se puede automatizar sin acceso a esa casilla — ver limitaciones más abajo).

## Instalación

```bash
cd automation
npm install
npx playwright install chromium
```

## Configuración

Los tests de transacciones necesitan una cuenta de prueba ya verificada. Configurala
por variable de entorno (nunca hardcodees credenciales en el código):

```bash
export TEST_EMAIL="tu-cuenta-de-prueba@ejemplo.com"
export TEST_PASSWORD="tu-contraseña"
```

En Windows (PowerShell):

```powershell
$env:TEST_EMAIL="tu-cuenta-de-prueba@ejemplo.com"
$env:TEST_PASSWORD="tu-contraseña"
```

Si no configurás estas variables, `tests/transactions.spec.js` se **salta
automáticamente** (no falla) y solo corre `tests/auth.spec.js`.

## Ejecución

```bash
npm test                    # corre toda la suite
npm run test:auth           # solo login/registro (no requiere cuenta)
npm run test:transactions   # solo alta de transacciones vía UI (requiere TEST_EMAIL/TEST_PASSWORD)
npm run test:api            # solo tests de API sobre /api/transactions (requiere TEST_EMAIL/TEST_PASSWORD)
npm run test:headed         # corre con el navegador visible, útil para debug
npm run report              # abre el reporte HTML de la última corrida
```

## Tests que documentan bugs a propósito (fallan hasta que se corrijan)

Dos tests están escritos para reflejar el comportamiento **esperado** (correcto), no
el actual, sobre dos hallazgos del `bugs/bug-report.md`. Es intencional que fallen
hoy — sirven como test de regresión: el día que alguien corrija el bug, el test
empieza a pasar solo, sin que nadie tenga que acordarse de escribirlo de nuevo.

- `auth.spec.js` → *"BUG - Hallazgo #4: el mensaje de error de un intento previo no
  se limpia..."* — espera que el mensaje de error viejo desaparezca al reintentar con
  campos vacíos. Hoy sigue visible.
- `transactions.spec.js` → *"TC-06 - BUG regresión: Monto = 0..."* — espera un
  mensaje específico ("El monto debe ser mayor a 0"). Hoy la app devuelve el mensaje
  genérico "Error al guardar. Revisá los datos.".

Si preferís que la suite quede 100% en verde en CI mientras el bug no se resuelve,
marcá esos dos tests con `test.fixme(...)` en vez de `test(...)`.

## Limitaciones conocidas / cómo verificar los selectores

Esta automatización se escribió originalmente en un entorno sandbox sin acceso
saliente al sitio real, por lo que los selectores se basaron en el texto y la
estructura observados en capturas de pantalla durante el testing exploratorio
manual (ver `bugs/bug-report.md`), usando locators de Playwright resilientes por
rol/label/texto (`getByRole`, `getByLabel`, `getByText`) en vez de selectores CSS
frágiles, que es la práctica recomendada.

**Actualización 18/07/2026:** se obtuvo acceso en vivo al sitio real (vía Chrome
automatizado) para verificar puntualmente el contrato de `POST /api/transactions`
— ver el payload/response documentados en `tests/api/transactions.api.spec.js` y en
`bugs/bug-report.md` (hallazgos #2 y #5), confirmados interceptando el tráfico real
de la app. Eso valida que la forma de los datos asumida en los tests es correcta.
Lo que **no** se pudo hacer en esa misma sesión es correr la suite completa de
Playwright de punta a punta contra el sitio (`npm test`), así que antes de confiar
en `auth.spec.js` / `transactions.spec.js` para CI, se sigue recomendando:

1. Correr `npm run test:headed` una vez y revisar visualmente que cada paso
   encuentre el elemento esperado.
2. Si algún selector no matchea, usar `npm run codegen` (abre el sitio real con el
   grabador de Playwright) para confirmar el texto/rol exacto y ajustar el locator.

## Estructura

```
automation/
├── package.json
├── playwright.config.js
├── fixtures/
│   └── auth.js          # helper de login reutilizado por los specs
├── tests/
│   ├── auth.spec.js
│   └── transactions.spec.js
└── README.md
```

## Opción B (API) — contrato confirmado

Se inspeccionó el tráfico de red real de la app (interceptando `fetch`/`XHR` en
vivo, 18/07/2026) mientras se creaba una transacción desde la UI.

**Autenticación (corregido 18/07/2026 tras verificarlo en vivo):** la cookie de
sesión de **Auth.js/NextAuth** (`__Secure-authjs.session-token`) alcanza para
`GET /api/auth/session`, pero **no alcanza por sí sola** para llamar a la API custom
del backend (`/api/accounts`, `/api/transactions`, etc.) — esos endpoints exigen
además un header `Authorization: Bearer <JWT>`. Ese JWT no es la cookie de sesión: se
obtiene leyendo el campo `apiToken` de la respuesta de `GET /api/auth/session`, y el
frontend lo adjunta a cada request vía un interceptor de axios. Sin ese header, un
request con la cookie de sesión válida igual recibe `401 Unauthorized` — se comprobó
en vivo antes de corregir esto (un primer intento de `transactions.api.spec.js` que
solo confiaba en la cookie fallaba). Flujo correcto: login por UI → `GET
/api/auth/session` (cookie) → extraer `apiToken` → mandarlo como `Authorization` en
todo lo demás.

`GET /api/accounts` devuelve un **árbol**, no una lista plana: cada cuenta puede
traer `children: [...]` con sus sub-cuentas, y cada nodo ya viene con su `balance`
calculado (rollup de sus descendientes) — confirmado en vivo: "Cuenta corriente"
aparece anidada dentro de "Tarjeta de Credito", que a su vez está anidada dentro de
"Banco Persona" (la cuenta raíz, con `"allowTransactions":false`). Ver
`bugs/bug-report.md`, hallazgo #2, para el bug de agregación que esto causa en el
Dashboard — la causa raíz de "Banco Persona" y el balance que no cerraba se terminó
de confirmar gracias a este árbol. `transactions.api.spec.js` incluye un helper
`flattenAccounts()` para poder buscar una cuenta por nombre en este árbol.

Contrato de `POST /api/transactions` confirmado:

```json
// Request (Gasto/Ingreso) — "type" es "EXPENSE" | "INCOME" | "TRANSFER"
{"type":"EXPENSE","amount":25,"currency":"USD","date":"2026-07-18","description":"...","accountId":"<uuid>","notes":""}
// TRANSFER además incluye "toAccountId":"<uuid>"

// Response 201 — el monto vuelve como STRING, no number
{"id":"<uuid>","type":"EXPENSE","amount":"25","currency":"USD","accountId":"<uuid>",
 "account":{"id":"<uuid>","parentId":"<uuid-o-null>","name":"Cuenta corriente","type":"CHECKING", ...}}

// Response 400 (ej. amount = 0) — el backend SÍ trae un mensaje específico,
// que la UI actualmente descarta (ver bugs/bug-report.md, hallazgo #5)
{"message":["amount must be a positive number"],"error":"Bad Request","statusCode":400}

// Response 500 con un accountId inexistente — debería ser 400/404 (ver
// bugs/bug-report.md, hallazgo #11)
{"statusCode":500,"message":"Internal server error"}
```

`tests/api/transactions.api.spec.js` implementa esta Opción B: usa `page.request`
(no un `request` standalone) para heredar las cookies de sesión ya logueadas vía UI,
resuelve el `apiToken` en un `beforeEach`, y cubre el camino feliz de los 3 tipos de
transacción más las validaciones negativas (monto 0, monto negativo, cuenta
inexistente, request sin `Authorization`) directamente contra la API.

### Verificado en vivo (18/07/2026) contra el sitio real vía Chrome

No se pudo correr `npx playwright test` desde este entorno (ver limitaciones más
arriba: sin salida a npm ni al sitio), pero se replicaron a mano, con la extensión de
Chrome, todas las aserciones de `transactions.spec.js` y de la API spec:

| Test | Resultado real |
|---|---|
| TC-01 (Gasto actualiza Balance total en -50) | **Fallaría** — el Balance total bajó -100, no -50 (hallazgo #2) |
| TC-03 (Transferencia mueve saldo origen/destino) | Pasa a nivel de cuentas individuales, pero el Balance total cambió cuando no debería (mismo hallazgo #2 — no cubierto por el test actual) |
| TC-04 (campos vacíos no envía) | Pasa |
| TC-05 (monto negativo rechazado) | Pasa |
| TC-06 (monto 0, mensaje específico) | Falla como se esperaba (hallazgo #5, es el test de regresión) |
| TC-07 (cuenta origen excluida del destino) | Pasa |
| API - camino feliz EXPENSE/INCOME/TRANSFER | Pasa (una vez corregida la autenticación con Bearer token) |
| API - monto 0 → 400 con mensaje específico | Pasa |
| API - monto negativo → 400 | Pasa |
| API - accountId inexistente → no 201 | Pasa (aunque devuelve 500 en vez de 400/404, hallazgo #11) |
| API - sin Authorization → 401 | Pasa |

No se pudo verificar `auth.spec.js` (login/registro sin sesión) porque la sesión
activa en el navegador conectado no tiene logout/login disponible sin exponer una
contraseña en texto plano a través de la automatización — pendiente de una corrida
manual o local.
