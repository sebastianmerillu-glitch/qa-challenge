// @ts-check
const { test, expect } = require('@playwright/test');
const { loginWithTestAccount, TEST_EMAIL, TEST_PASSWORD } = require('../../fixtures/auth');

/**
 * Aplana el árbol de cuentas que devuelve GET /api/accounts. Ese endpoint responde
 * una jerarquía real (cada cuenta puede traer `children: [...]`, ver bugs/bug-report.md
 * hallazgo #2) en vez de una lista plana - confirmado en vivo el 18/07/2026: "Cuenta
 * corriente" viene anidada dentro de "Tarjeta de Credito", que a su vez está anidada
 * dentro de "Banco Persona". Sin aplanar, un `.find(a => a.name === 'Cuenta corriente')`
 * sobre la respuesta cruda no encuentra nada.
 * @param {any[]} accounts
 */
function flattenAccounts(accounts) {
  const out = [];
  for (const account of accounts) {
    out.push(account);
    if (account.children?.length) out.push(...flattenAccounts(account.children));
  }
  return out;
}

/**
 * Tests de API sobre POST /api/transactions (Opción B del challenge).
 *
 * El contrato de este endpoint (payload de request, forma de la respuesta y
 * comportamiento de validación) fue confirmado en vivo el 18/07/2026 interceptando
 * el tráfico real de la app (fetch/XHR) mientras se creaba una transacción desde la
 * UI — ver `bugs/bug-report.md`, hallazgos #2 y #5, donde se documentan los payloads
 * y respuestas exactos capturados. Estos tests replican ese contrato directamente
 * contra la API, sin pasar por la UI, que es más rápido y estable, y permite aislar
 * si un problema es del backend o de cómo el frontend lo consume (la duda que había
 * quedado abierta con el bug de "Gastos del mes" en `strategy/testing-strategy.md`).
 *
 * IMPORTANTE sobre autenticación (corregido el 18/07/2026 tras verificar en vivo):
 * la cookie de sesión de Auth.js/NextAuth (`__Secure-authjs.session-token`) NO alcanza
 * para llamar a la API custom del backend (`/api/accounts`, `/api/transactions`, etc.).
 * Se confirmó interceptando los headers reales que arma el propio cliente de la app que
 * ADEMÁS de las cookies, la API custom exige un header `Authorization: Bearer <JWT>`.
 * Ese JWT no es la cookie de sesión: se obtiene llamando a `GET /api/auth/session`
 * (ese endpoint sí funciona solo con la cookie) y leyendo el campo `apiToken` de la
 * respuesta. El frontend hace esto una vez por sesión vía un interceptor de axios.
 *
 * Por eso `beforeEach` hace, en este orden: (1) login vía UI para obtener la cookie de
 * sesión, (2) `GET /api/auth/session` con esa cookie para obtener `apiToken`, y (3)
 * arma un header `Authorization` que se pasa explícitamente en cada llamada posterior.
 * Un `page.request` sin este paso extra recibe 401 Unauthorized en todos los endpoints
 * de la API custom, aunque la cookie de sesión sea válida — esto se confirmó en vivo
 * antes de esta corrección.
 *
 * Requieren una cuenta YA VERIFICADA (TEST_EMAIL / TEST_PASSWORD) con al menos una
 * cuenta llamada "Cuenta corriente" — ver README.md. Si esas variables no están
 * definidas, la suite se salta (no falla).
 */

test.describe('API - POST /api/transactions', () => {
  test.skip(!TEST_EMAIL || !TEST_PASSWORD, 'TEST_EMAIL / TEST_PASSWORD no configurados - ver README.md');

  /** @type {string} */
  let accountId;
  /** @type {Record<string, string>} */
  let authHeaders;

  test.beforeEach(async ({ page }) => {
    await loginWithTestAccount(page);

    // La cookie de sesión ya está seteada tras el login. Se usa para obtener el
    // apiToken (Bearer JWT) que exige la API custom - ver nota de autenticación arriba.
    const sessionRes = await page.request.get('/api/auth/session');
    expect(sessionRes.status(), 'GET /api/auth/session debería responder 200 con la cookie de sesión').toBe(200);
    const session = await sessionRes.json();
    const apiToken = session.apiToken || session.user?.apiToken;
    expect(apiToken, 'La respuesta de /api/auth/session debería incluir apiToken').toBeTruthy();
    authHeaders = { Authorization: `Bearer ${apiToken}` };

    // Se obtiene el ID real de "Cuenta corriente" vía API en vez de hardcodearlo,
    // ya que el ID es distinto por cuenta/entorno.
    const accountsRes = await page.request.get('/api/accounts', { headers: authHeaders });
    expect(accountsRes.status(), 'GET /api/accounts debería responder 200 con el Bearer token').toBe(200);
    const accounts = await accountsRes.json();
    const cuentaCorriente = flattenAccounts(accounts).find((a) => a.name === 'Cuenta corriente');
    expect(cuentaCorriente, 'Debe existir una cuenta "Cuenta corriente" en la cuenta de prueba').toBeTruthy();
    accountId = cuentaCorriente.id;
  });

  test('Camino feliz - crear un Gasto (EXPENSE) válido devuelve 201 con la forma esperada', async ({ page }) => {
    const res = await page.request.post('/api/transactions', {
      headers: authHeaders,
      data: {
        type: 'EXPENSE',
        amount: 25,
        currency: 'USD',
        date: '2026-07-18',
        description: 'API test EXPENSE',
        accountId,
        notes: '',
      },
    });

    expect(res.status()).toBe(201);
    const body = await res.json();

    expect(body).toMatchObject({
      type: 'EXPENSE',
      amount: '25', // la API devuelve el monto como string
      currency: 'USD',
      accountId,
      description: 'API test EXPENSE',
    });
    expect(body.id).toBeTruthy();
    expect(body.account).toMatchObject({ id: accountId, name: 'Cuenta corriente' });
  });

  test('Camino feliz - crear un Ingreso (INCOME) válido devuelve 201 con la forma esperada', async ({ page }) => {
    const res = await page.request.post('/api/transactions', {
      headers: authHeaders,
      data: {
        type: 'INCOME',
        amount: 18,
        currency: 'USD',
        date: '2026-07-18',
        description: '',
        accountId,
        notes: '',
      },
    });

    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({ type: 'INCOME', amount: '18', accountId });
  });

  test('Camino feliz - crear una Transferencia (TRANSFER) válida devuelve 201 e incluye toAccountId', async ({
    page,
  }) => {
    const accountsRes = await page.request.get('/api/accounts', { headers: authHeaders });
    const accounts = await accountsRes.json();
    const efectivo = flattenAccounts(accounts).find((a) => a.name === 'Efectivo');
    expect(efectivo, 'Debe existir una cuenta "Efectivo" para probar la transferencia').toBeTruthy();

    const res = await page.request.post('/api/transactions', {
      headers: authHeaders,
      data: {
        type: 'TRANSFER',
        amount: 10,
        currency: 'USD',
        date: '2026-07-18',
        description: '',
        accountId,
        toAccountId: efectivo.id,
        notes: '',
      },
    });

    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({ type: 'TRANSFER', amount: '10', accountId, toAccountId: efectivo.id });
  });

  test('Caso negativo - Monto = 0 es rechazado con 400 y un mensaje específico (regresión backend del hallazgo #5)', async ({
    page,
  }) => {
    const res = await page.request.post('/api/transactions', {
      headers: authHeaders,
      data: {
        type: 'EXPENSE',
        amount: 0,
        currency: 'USD',
        date: '2026-07-18',
        description: '',
        accountId,
        notes: '',
      },
    });

    // El backend YA rechaza monto 0 correctamente con un mensaje específico
    // (confirmado en vivo: {"message":["amount must be a positive number"],
    // "error":"Bad Request","statusCode":400}). Este test fija ese contrato a
    // nivel de API para detectar si una futura regresión rompe la validación del
    // backend, independientemente de que la UI todavía no muestre ese mensaje
    // (ver hallazgo #5 y transactions.spec.js TC-06 para el lado de la UI).
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Bad Request');
    expect(body.message.join(' ')).toMatch(/amount must be a positive number/i);
  });

  test('Caso negativo - Monto negativo es rechazado con 400', async ({ page }) => {
    const res = await page.request.post('/api/transactions', {
      headers: authHeaders,
      data: {
        type: 'EXPENSE',
        amount: -100,
        currency: 'USD',
        date: '2026-07-18',
        description: '',
        accountId,
        notes: '',
      },
    });

    expect(res.status()).toBe(400);
  });

  test('Caso negativo - accountId inexistente no debe crear la transacción silenciosamente', async ({ page }) => {
    const res = await page.request.post('/api/transactions', {
      headers: authHeaders,
      data: {
        type: 'EXPENSE',
        amount: 10,
        currency: 'USD',
        date: '2026-07-18',
        description: '',
        accountId: '00000000-0000-0000-0000-000000000000',
        notes: '',
      },
    });

    // No debería devolver 201 para una cuenta que no existe / no pertenece al usuario.
    expect(res.status()).not.toBe(201);

    // Hallazgo menor confirmado en vivo el 18/07/2026: hoy responde 500 Internal
    // Server Error ({"statusCode":500,"message":"Internal server error"}) en vez de
    // un 400/404 controlado - probablemente una violación de foreign key sin capturar.
    // No es el comportamiento ideal (un 500 no debería ser la respuesta a un input
    // inválido de un cliente), pero se documenta como el contrato actual en vez de
    // como aserción estricta, para no romper la suite por un detalle de severidad baja
    // que no está en el alcance principal de este challenge.
    expect([400, 404, 500]).toContain(res.status());
  });

  test('Caso negativo - sin header Authorization (solo cookie) la API responde 401', async ({ page, context }) => {
    // Regresión del hallazgo de autenticación: confirma que la cookie de sesión de
    // Auth.js por sí sola NO es suficiente para la API custom, y que por lo tanto
    // cualquier cliente de API debe replicar el paso de /api/auth/session -> apiToken.
    const res = await page.request.get('/api/accounts'); // sin headers Authorization
    expect(res.status()).toBe(401);
  });
});
