# Casos de Prueba — Alta de Transacción (Gasto / Ingreso / Transferencia)

**Aplicación:** mac capital – Finance Tracker
**URL:** https://trackerapp.maccapital.io/
**Funcionalidad seleccionada:** Alta de transacción, accesible desde el Dashboard mediante el botón flotante "+" → "Transacción" (pestañas Gasto / Ingreso / Transferencia).

**Justificación de la elección:** es la funcionalidad núcleo de la aplicación — un finance tracker existe para registrar movimientos de dinero, y el resto de las pantallas (Dashboard, Analytics, Categorías) dependen de que estos datos se registren correctamente. Durante el testing exploratorio se detectaron varios comportamientos inesperados en esta funcionalidad (ver `bugs/bug-report.md`, hallazgos 1, 2, 5 y 6), lo que refuerza la importancia de cubrirla con casos de prueba formales.

**Precondición general para todos los casos:** existe una cuenta de usuario válida, con email verificado, con sesión iniciada, y con al menos dos cuentas activas configuradas (ej. "Cuenta corriente" y "Efectivo").

---

## TC-01 — Alta exitosa de un Gasto (happy path)

| Campo | Detalle |
|---|---|
| **ID** | TC-01 |
| **Nombre** | Registrar un gasto válido con todos los campos completos |
| **Precondiciones** | Usuario logueado, con cuenta "Cuenta corriente" activa y saldo disponible. |
| **Pasos** | 1. En el Dashboard, click en el botón "+".<br>2. Click en "Transacción".<br>3. Verificar que la pestaña "Gasto" esté seleccionada por defecto.<br>4. Seleccionar Cuenta origen = "Cuenta corriente".<br>5. Ingresar Monto = 50.<br>6. Verificar que la Moneda se autocompletó según la cuenta.<br>7. Dejar la Fecha por defecto (hoy).<br>8. Seleccionar una Categoría (ej. "Supermercado" o similar).<br>9. Ingresar Descripción = "Compra semanal".<br>10. Click en "Guardar". |
| **Resultado esperado** | La transacción se guarda sin errores, el modal se cierra, y el Dashboard refleja el descuento en "Balance total" y en el saldo de "Cuenta corriente". La transacción aparece en la sección "Transacciones" → "Historial". |
| **Prioridad** | Alta |

---

## TC-02 — Alta exitosa de un Ingreso (happy path alternativo)

| Campo | Detalle |
|---|---|
| **ID** | TC-02 |
| **Nombre** | Registrar un ingreso válido |
| **Precondiciones** | Usuario logueado, con al menos una cuenta activa. |
| **Pasos** | 1. Dashboard → "+" → "Transacción".<br>2. Click en la pestaña "Ingreso".<br>3. Seleccionar Cuenta origen = "Cuenta corriente".<br>4. Ingresar Monto = 100.<br>5. Dejar Fecha por defecto.<br>6. Dejar Categoría = "Sin categoría".<br>7. Click en "Guardar". |
| **Resultado esperado** | La transacción se guarda correctamente. "Balance total", el saldo de "Cuenta corriente" e "Ingresos del mes" en el Dashboard aumentan en 100 (verificar también que "Ingresos del mes" se actualice sin demoras anómalas — ver hallazgo de bug relacionado a "Gastos del mes"). |
| **Prioridad** | Alta |

---

## TC-03 — Alta exitosa de una Transferencia entre cuentas propias (caso alternativo)

| Campo | Detalle |
|---|---|
| **ID** | TC-03 |
| **Nombre** | Transferir dinero entre dos cuentas propias del usuario |
| **Precondiciones** | Usuario logueado, con al menos dos cuentas activas (ej. "Cuenta corriente" y "Efectivo"), la cuenta origen con saldo suficiente. |
| **Pasos** | 1. Dashboard → "+" → "Transacción".<br>2. Click en la pestaña "Transferencia".<br>3. Seleccionar Cuenta origen = "Cuenta corriente".<br>4. Seleccionar Cuenta destino = "Efectivo".<br>5. Ingresar Monto = 20.<br>6. Click en "Guardar". |
| **Resultado esperado** | El saldo de "Cuenta corriente" disminuye en 20 y el saldo de "Efectivo" aumenta en 20. El "Balance total" no cambia (es un movimiento interno entre cuentas propias, no un ingreso ni un gasto real). |
| **Prioridad** | Alta |

---

## TC-04 — Intento de guardar con campos obligatorios vacíos (caso negativo)

| Campo | Detalle |
|---|---|
| **ID** | TC-04 |
| **Nombre** | Validar que no se puede guardar una transacción sin los campos obligatorios |
| **Precondiciones** | Usuario logueado. |
| **Pasos** | 1. Dashboard → "+" → "Transacción".<br>2. Sin completar ningún campo (Cuenta origen, Monto), click directo en "Guardar". |
| **Resultado esperado** | El formulario no se envía; se muestra una validación indicando que el/los campo(s) obligatorio(s) deben completarse (Cuenta origen y Monto, como mínimo). No debe crearse ninguna transacción ni modificarse ningún saldo. |
| **Prioridad** | Alta |

---

## TC-05 — Intento de guardar un gasto con monto negativo (caso negativo)

| Campo | Detalle |
|---|---|
| **ID** | TC-05 |
| **Nombre** | Validar que no se acepta un monto negativo |
| **Precondiciones** | Usuario logueado, con "Cuenta corriente" activa. |
| **Pasos** | 1. Dashboard → "+" → "Transacción" → pestaña "Gasto".<br>2. Cuenta origen = "Cuenta corriente".<br>3. Monto = -100.<br>4. Click en "Guardar". |
| **Resultado esperado** | El formulario rechaza el envío con un mensaje de validación (ej. "El valor debe ser superior o igual a 0"). No se crea la transacción. |
| **Prioridad** | Media |

---

## TC-06 — Guardar un gasto con monto igual a 0 (edge case / valor límite)

| Campo | Detalle |
|---|---|
| **ID** | TC-06 |
| **Nombre** | Validar el comportamiento del sistema con el valor límite Monto = 0 |
| **Precondiciones** | Usuario logueado, con "Cuenta corriente" activa. |
| **Pasos** | 1. Dashboard → "+" → "Transacción" → pestaña "Gasto".<br>2. Cuenta origen = "Cuenta corriente".<br>3. Monto = 0.<br>4. Completar Fecha (por defecto) y click en "Guardar". |
| **Resultado esperado** | El sistema debería rechazar el valor 0 de forma clara y consistente entre frontend y backend, informando al usuario que el monto debe ser mayor a 0. *(Nota: en la ejecución real de este caso se detectó una inconsistencia — ver Hallazgo 5 en `bugs/bug-report.md` — donde el frontend permite 0 pero el backend lo rechaza con un mensaje genérico que no explica el motivo).* |
| **Prioridad** | Media |

---

## TC-07 — La cuenta origen no debe estar disponible como cuenta destino en una Transferencia (edge case funcional)

| Campo | Detalle |
|---|---|
| **ID** | TC-07 |
| **Nombre** | Verificar que no se puede transferir dinero de una cuenta a sí misma |
| **Precondiciones** | Usuario logueado, con al menos dos cuentas activas. |
| **Pasos** | 1. Dashboard → "+" → "Transacción" → pestaña "Transferencia".<br>2. Seleccionar Cuenta origen = "Cuenta corriente".<br>3. Abrir el selector de "Cuenta destino" y revisar las opciones disponibles. |
| **Resultado esperado** | La cuenta ya seleccionada como origen ("Cuenta corriente") no debe aparecer en la lista de opciones de "Cuenta destino", evitando así una transferencia inválida a la misma cuenta. |
| **Prioridad** | Media |

---

## TC-08 — Sincronización automática de moneda según la cuenta seleccionada (edge case / regla de negocio)

| Campo | Detalle |
|---|---|
| **ID** | TC-08 |
| **Nombre** | Verificar que el campo Moneda se actualiza automáticamente al elegir una Cuenta origen |
| **Precondiciones** | Usuario logueado, con cuentas en distintas monedas configuradas (o al menos con una cuenta en USD). |
| **Pasos** | 1. Dashboard → "+" → "Transacción" (cualquier pestaña).<br>2. Antes de seleccionar cuenta, observar el valor por defecto del campo "Moneda" (CLP).<br>3. Seleccionar Cuenta origen = "Cuenta corriente" (cuenta en USD).<br>4. Observar el campo "Moneda" nuevamente. |
| **Resultado esperado** | Al seleccionar la cuenta, el campo de moneda debe actualizarse automáticamente a la moneda de esa cuenta (USD), evitando que el usuario registre un monto en una moneda distinta a la de la cuenta por error. También debe verificarse que el label de ese campo sea coherente con la pestaña activa (ver Hallazgo 10 del bug report, donde el label queda fijo en "Moneda del gasto" sin importar la pestaña). |
| **Prioridad** | Baja |

---

## Resumen de cobertura

| Tipo de caso | IDs |
|---|---|
| Happy path | TC-01, TC-02 |
| Caso alternativo | TC-03, TC-08 |
| Caso negativo | TC-04, TC-05 |
| Validación / valor límite (edge case) | TC-06, TC-07 |
