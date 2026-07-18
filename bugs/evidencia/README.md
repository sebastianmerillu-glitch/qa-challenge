# Evidencia — capturas de pantalla

Esta carpeta contiene las capturas de pantalla referenciadas desde `bugs/bug-report.md`.
Guardá cada captura con el nombre exacto indicado para que los links del reporte
funcionen correctamente.

| Archivo esperado | Hallazgo | Descripción de la captura |
|---|---|---|
| `hallazgo-01-a-gastos-antes.png` | 1 | Dashboard justo después de guardar el gasto (Gastos del mes = USD 0) |
| `hallazgo-01-b-gastos-despues.png` | 1 | Mismo Dashboard minutos después, sin recargar (Gastos del mes = USD 50) |
| `hallazgo-02-cuentas.png` | 2 | Pantalla "Cuentas" con la jerarquía Banco Persona / Tarjeta de Credito / Cuenta corriente y el Balance total |
| `hallazgo-03-a-registro-exitoso.png` | 3 | Mensaje "Cuenta creada..." al registrarse con email de dominio inexistente |
| `hallazgo-03-b-login-fallido.png` | 3 | Intento de login con esa cuenta, mensaje de error genérico |
| `hallazgo-03-c-email-duplicado.png` | 3 | Intento de re-registro con el mismo email, "El email ya está registrado" |
| `hallazgo-04-error-obsoleto.png` | 4 | Formulario de registro vacío con el mensaje de error del intento anterior |
| `hallazgo-05-monto-cero.png` | 5 | Formulario de transacción con Monto = 0 y el error genérico |
| `hallazgo-06-dropdown-cuenta.png` | 6 | Dropdown de "Cuenta origen" con "Efectivo" desalineado |
| `hallazgo-07-terminos.png` (opcional) | 7 | Sección 8-10 de Términos y Condiciones mostrando el salto de numeración |
| `hallazgo-08-email-branding.png` | 8 | Email de verificación con asunto "Finance Tracker" |
| `hallazgo-09-sin-confirmacion.png` | 9 | Pantalla de login tras verificar el email, sin mensaje de confirmación |
| `hallazgo-10-a-ingreso.png` | 10 | Pestaña "Ingreso" con el label "Moneda del gasto" |
| `hallazgo-10-b-transferencia.png` | 10 | Pestaña "Transferencia" con el mismo label |

Si preferís usar otros nombres de archivo, actualizá también los links
correspondientes en `bugs/bug-report.md` (buscá `evidencia/` en el archivo).
