// Helpers de autenticación reutilizados por los distintos specs.
//
// Los tests que requieren una sesión iniciada (tests/transactions.spec.js) necesitan
// una cuenta YA VERIFICADA por email, ya que el flujo de verificación depende de un
// correo real (ver bugs/bug-report.md, hallazgo "Sin confirmación visual al verificar
// el email"). Por eso el login se resuelve con credenciales provistas por variables
// de entorno, en lugar de registrar una cuenta nueva en cada corrida.
//
// Ver automation/README.md para cómo configurar TEST_EMAIL y TEST_PASSWORD.

const TEST_EMAIL = process.env.TEST_EMAIL;
const TEST_PASSWORD = process.env.TEST_PASSWORD;

/**
 * Inicia sesión con las credenciales de prueba configuradas por variables de entorno
 * y espera a que la navegación al Dashboard se complete.
 * @param {import('@playwright/test').Page} page
 */
async function loginWithTestAccount(page) {
  if (!TEST_EMAIL || !TEST_PASSWORD) {
    throw new Error(
      'Faltan las variables de entorno TEST_EMAIL / TEST_PASSWORD. ' +
        'Configuralas con una cuenta ya verificada antes de correr estos tests (ver README).'
    );
  }

  await page.goto('/login');
  await page.getByRole('tab', { name: /iniciar sesión/i }).click();
  await page.getByLabel(/^email$/i).fill(TEST_EMAIL);
  await page.getByLabel(/^contraseña$/i).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: /^ingresar$/i }).click();

  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
}

module.exports = { loginWithTestAccount, TEST_EMAIL, TEST_PASSWORD };
