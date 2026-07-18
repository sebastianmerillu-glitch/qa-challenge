// @ts-check
const { test, expect } = require('@playwright/test');
const { loginWithTestAccount, TEST_EMAIL, TEST_PASSWORD } = require('../fixtures/auth');

/**
 * Tests E2E sobre el flujo de "Alta de transacción" (Gasto / Ingreso / Transferencia),
 * la funcionalidad de negocio principal de mac capital. Automatizan los casos de
 * test-cases/test-cases.md (TC-01, TC-03, TC-04, TC-05, TC-06, TC-07).
 *
 * Requieren una cuenta YA VERIFICADA. Ver README.md para configurar TEST_EMAIL / TEST_PASSWORD.
 * Si esas variables no están definidas, la suite completa se salta (no falla) para que
 * el resto de la automatización (tests/auth.spec.js) se pueda correr sin credenciales.
 */

test.describe('Alta de transacción', () => {
  test.skip(!TEST_EMAIL || !TEST_PASSWORD, 'TEST_EMAIL / TEST_PASSWORD no configurados - ver README.md');

  test.beforeEach(async ({ page }) => {
    await loginWithTestAccount(page);
  });

  /** Abre el modal "Nueva transacción" desde el botón flotante "+" del Dashboard. */
  async function openNewTransactionModal(page) {
    await page.getByRole('button', { name: '+' }).click();
    await page.getByRole('button', { name: /^transacción$/i }).click();
    await expect(page.getByText('Nueva transacción')).toBeVisible();
  }

  /** Lee el balance numérico (USD) de una card del Dashboard a partir de su etiqueta. */
  async function readBalance(page, label) {
    const card = page.locator('text=' + label).locator('..');
    const text = await card.textContent();
    const match = text?.match(/-?\d+(\.\d+)?/);
    return match ? parseFloat(match[0]) : null;
  }

  test('TC-01 - Alta exitosa de un Gasto actualiza el Balance total', async ({ page }) => {
    const balanceAntes = await readBalance(page, 'Balance total');

    await openNewTransactionModal(page);
    await page.getByRole('tab', { name: /^gasto$/i }).click().catch(() => {});
    await page.getByLabel(/cuenta origen/i).click();
    await page.getByText('Cuenta corriente', { exact: true }).click();
    await page.getByLabel(/^monto$/i).fill('50');
    await page.getByRole('button', { name: /^guardar$/i }).click();

    await expect(page.getByText('Nueva transacción')).not.toBeVisible({ timeout: 10000 });

    const balanceDespues = await readBalance(page, 'Balance total');
    expect(balanceDespues).toBe((balanceAntes ?? 0) - 50);
  });

  test('TC-04 - No permite guardar una transacción con campos obligatorios vacíos', async ({ page }) => {
    await openNewTransactionModal(page);
    await page.getByRole('button', { name: /^guardar$/i }).click();
    // La validación nativa bloquea el envío: el modal sigue abierto.
    await expect(page.getByText('Nueva transacción')).toBeVisible();
  });

  test('TC-05 - No permite un monto negativo', async ({ page }) => {
    await openNewTransactionModal(page);
    await page.getByLabel(/cuenta origen/i).click();
    await page.getByText('Cuenta corriente', { exact: true }).click();
    await page.getByLabel(/^monto$/i).fill('-100');
    await page.getByRole('button', { name: /^guardar$/i }).click();

    await expect(page.getByText('Nueva transacción')).toBeVisible();
    await expect(page.getByText(/el valor debe ser superior o igual a 0/i)).toBeVisible();
  });

  test('TC-06 - BUG regresión: Monto = 0 debería rechazarse con un mensaje claro', async ({ page }) => {
    await openNewTransactionModal(page);
    await page.getByLabel(/cuenta origen/i).click();
    await page.getByText('Cuenta corriente', { exact: true }).click();
    await page.getByLabel(/^monto$/i).fill('0');
    await page.getByRole('button', { name: /^guardar$/i }).click();

    // Documentado en bugs/bug-report.md (hallazgo #5): interceptando la request real
    // se confirmó que el BACKEND ya devuelve un mensaje específico y correcto
    // ("amount must be a positive number", HTTP 400), pero el FRONTEND lo descarta
    // y muestra siempre el texto genérico "Error al guardar. Revisá los datos."
    // Este test queda para marcar la regresión una vez que la UI empiece a
    // propagar el mensaje que la API ya provee.
    await expect(page.getByText(/el monto debe ser mayor a 0/i)).toBeVisible();
  });

  test('TC-07 - La cuenta origen no debe listarse como cuenta destino en una Transferencia', async ({ page }) => {
    await openNewTransactionModal(page);
    await page.getByRole('tab', { name: /^transferencia$/i }).click().catch(() => {});
    await page.getByLabel(/cuenta origen/i).click();
    await page.getByText('Cuenta corriente', { exact: true }).click();

    await page.getByLabel(/cuenta destino/i).click();
    const destinoOptions = page.locator('[role="listbox"], [role="menu"]').getByText('Cuenta corriente', { exact: true });
    await expect(destinoOptions).toHaveCount(0);
  });

  test('TC-03 - Transferencia entre cuentas propias mueve el saldo de una cuenta a otra', async ({ page }) => {
    const origenAntes = await readBalance(page, 'Cuenta corriente');
    const destinoAntes = await readBalance(page, 'Efectivo');

    await openNewTransactionModal(page);
    await page.getByRole('tab', { name: /^transferencia$/i }).click().catch(() => {});
    await page.getByLabel(/cuenta origen/i).click();
    await page.getByText('Cuenta corriente', { exact: true }).click();
    await page.getByLabel(/cuenta destino/i).click();
    await page.getByText('Efectivo', { exact: true }).click();
    await page.getByLabel(/^monto$/i).fill('20');
    await page.getByRole('button', { name: /^guardar$/i }).click();

    await expect(page.getByText('Nueva transacción')).not.toBeVisible({ timeout: 10000 });

    const origenDespues = await readBalance(page, 'Cuenta corriente');
    const destinoDespues = await readBalance(page, 'Efectivo');

    expect(origenDespues).toBe((origenAntes ?? 0) - 20);
    expect(destinoDespues).toBe((destinoAntes ?? 0) + 20);
  });
});
