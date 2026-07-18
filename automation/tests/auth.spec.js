// @ts-check
const { test, expect } = require('@playwright/test');

/**
 * Tests E2E sobre el flujo de autenticación (login / registro) de mac capital.
 *
 * Estos tests NO requieren una cuenta pre-existente: cubren la carga de la pantalla
 * y las validaciones de formulario (frontend + backend) relevadas durante el testing
 * exploratorio manual (ver bugs/bug-report.md y test-cases/test-cases.md).
 *
 * Nota: los selectores están basados en el comportamiento observado manualmente
 * durante la sesión de exploración (capturas de pantalla). Si al correr los tests
 * algún selector no matchea (la app cambió texto/estructura), usar
 * `npm run codegen` para regenerar el selector correcto contra el sitio real.
 */

test.describe('Login - carga y validaciones', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
  });

  test('la pantalla de login carga con los elementos principales', async ({ page }) => {
    await expect(page.getByText('mac capital')).toBeVisible();
    await expect(page.getByRole('button', { name: /continuar con google/i })).toBeVisible();
    await expect(page.getByLabel(/^email$/i)).toBeVisible();
    await expect(page.getByLabel(/^contraseña$/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /^ingresar$/i })).toBeVisible();
    await expect(page.getByText(/¿olvidaste tu contraseña\?/i)).toBeVisible();
  });

  test('no permite enviar el formulario de login con campos vacíos', async ({ page }) => {
    await page.getByRole('button', { name: /^ingresar$/i }).click();
    // La validación nativa del navegador bloquea el submit: seguimos en /login
    await expect(page).toHaveURL(/\/login/);
  });

  test('muestra un mensaje de error genérico con credenciales inválidas', async ({ page }) => {
    await page.getByLabel(/^email$/i).fill(`no-existe-${Date.now()}@example.com`);
    await page.getByLabel(/^contraseña$/i).fill('ClaveInventada123');
    await page.getByRole('button', { name: /^ingresar$/i }).click();

    // El mensaje es intencionalmente genérico (ver bugs/bug-report.md - buena práctica
    // de seguridad anti user-enumeration), por eso solo verificamos que aparezca un error.
    await expect(page.getByText(/email o contraseña incorrectos/i)).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Registro - validaciones de formulario', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /^registrarse$/i }).click();
    // Aceptar T&C es precondición para que se habiliten los botones de submit.
    await page.getByRole('checkbox').check();
  });

  test('el botón "Crear cuenta" está deshabilitado hasta aceptar los Términos y Condiciones', async ({ page }) => {
    await page.getByRole('checkbox').uncheck();
    await expect(page.getByRole('button', { name: /crear cuenta/i })).toBeDisabled();

    await page.getByRole('checkbox').check();
    await expect(page.getByRole('button', { name: /crear cuenta/i })).toBeEnabled();
  });

  test('muestra error si las contraseñas no coinciden', async ({ page }) => {
    await page.getByLabel(/nombre/i).fill('QA');
    await page.getByLabel(/apellido/i).fill('Automation');
    await page.getByLabel(/^email$/i).fill(`qa-mismatch-${Date.now()}@example.com`);
    await page.getByLabel(/^contraseña$/i).fill('Password123');
    await page.getByLabel(/repetir contraseña/i).fill('Password456');
    await page.getByRole('button', { name: /crear cuenta/i }).click();

    await expect(page.getByText(/las contraseñas no coinciden/i)).toBeVisible();
  });

  test('muestra error si la contraseña tiene menos de 8 caracteres', async ({ page }) => {
    await page.getByLabel(/nombre/i).fill('QA');
    await page.getByLabel(/apellido/i).fill('Automation');
    await page.getByLabel(/^email$/i).fill(`qa-short-pass-${Date.now()}@example.com`);
    await page.getByLabel(/^contraseña$/i).fill('abc12');
    await page.getByLabel(/repetir contraseña/i).fill('abc12');
    await page.getByRole('button', { name: /crear cuenta/i }).click();

    await expect(page.getByText(/la contraseña debe tener al menos 8 caracteres/i)).toBeVisible();
  });

  test('BUG - Hallazgo #4: el mensaje de error de un intento previo no se limpia en un reintento con campos vacíos', async ({ page }) => {
    // Primero, forzamos el error "contraseña < 8 caracteres"
    await page.getByLabel(/nombre/i).fill('QA');
    await page.getByLabel(/apellido/i).fill('Automation');
    await page.getByLabel(/^email$/i).fill(`qa-stale-error-${Date.now()}@example.com`);
    await page.getByLabel(/^contraseña$/i).fill('abc12');
    await page.getByLabel(/repetir contraseña/i).fill('abc12');
    await page.getByRole('button', { name: /crear cuenta/i }).click();
    await expect(page.getByText(/la contraseña debe tener al menos 8 caracteres/i)).toBeVisible();

    // Ahora vaciamos todos los campos y reenviamos, sin recargar la página
    await page.getByLabel(/nombre/i).fill('');
    await page.getByLabel(/apellido/i).fill('');
    await page.getByLabel(/^email$/i).fill('');
    await page.getByLabel(/^contraseña$/i).fill('');
    await page.getByLabel(/repetir contraseña/i).fill('');

    // Este test documenta el bug: se espera que el mensaje del intento anterior
    // YA NO esté visible, pero al momento del reporte seguía apareciendo.
    // Se deja como test que debe empezar a pasar una vez resuelto el bug.
    await expect(page.getByText(/la contraseña debe tener al menos 8 caracteres/i)).not.toBeVisible();
  });
});
