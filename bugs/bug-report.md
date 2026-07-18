# Bug Report — mac capital (trackerapp.maccapital.io)

**Aplicación:** mac capital – Finance Tracker
**URL:** https://trackerapp.maccapital.io/
**Fecha de testing:** 15–17 de julio de 2026
**Alcance explorado:** Autenticación (login, registro, verificación de email), Dashboard, alta de transacciones (Gasto / Ingreso / Transferencia / En cuotas), contenido legal (Términos y Condiciones, Política de Privacidad).
**Metodología:** Testing exploratorio manual guiado por sesiones y capturas de pantalla, con reproducción y confirmación de cada hallazgo antes de documentarlo.

**Evidencia:** las capturas de pantalla referenciadas en cada hallazgo se encuentran en la carpeta [`bugs/evidencia/`](./evidencia/), con nombres de archivo que indican a qué hallazgo corresponden (ej. `hallazgo-01-a.png`).

A continuación se listan los hallazgos ordenados por severidad (Alta → Baja). Al final se incluye una sección de notas adicionales con observaciones menores y comportamientos verificados como correctos.

---

## 1. Demora en la actualización de "Gastos del mes" tras registrar un gasto

**Severidad:** 🔴 Alta

**Descripción:**
Al crear una transacción de tipo "Gasto", el "Balance total" y el balance de la cuenta origen se actualizan de forma inmediata, pero la card "Gastos · [mes]" del Dashboard no refleja el nuevo gasto al instante. Durante una ventana de tiempo (varios minutos, sin recargar la página ni realizar ninguna otra acción), el Dashboard muestra datos financieros inconsistentes entre sí: el balance ya descontó el gasto, pero el resumen de gastos del mes sigue en 0. Eventualmente el valor se autocorrige solo, sin intervención del usuario, lo que indica un problema de actualización asíncrona / consistencia eventual en el cálculo de los agregados del dashboard (probablemente un recálculo diferido en el backend).

**Pasos para reproducir:**
1. Iniciar sesión con una cuenta verificada.
2. En el Dashboard, click en el botón "+" → "Transacción" → pestaña "Gasto".
3. Completar: Cuenta origen = "Cuenta corriente", Monto = 50, Moneda = USD, Fecha = hoy, Categoría = "Sin categoría", Descripción = vacía.
4. Click en "Guardar".
5. Observar inmediatamente las cards del Dashboard: "Balance total" y el balance de "Cuenta corriente" ya reflejan el gasto (bajan a -50), pero "Gastos · [mes]" sigue en USD 0.
6. Esperar unos minutos sin recargar la página ni interactuar con la app, y volver a mirar la card "Gastos del mes".

**Resultado esperado:**
La card "Gastos del mes" debería sumar el monto del gasto inmediatamente al guardar la transacción, de forma consistente con el resto de las cifras del Dashboard.

**Resultado actual:**
"Gastos del mes" permanece en USD 0 por un período perceptible de tiempo (varios minutos) después de guardar el gasto, mientras el resto de las cifras (Balance total, balance de cuenta) ya están actualizadas. El valor eventualmente se corrige solo.

**Evidencia:**
![Dashboard justo después de guardar el gasto — Gastos del mes en USD 0](evidencia/hallazgo-01-a-gastos-antes.png)
![Mismo Dashboard minutos después, sin recargar — Gastos del mes en USD 50](evidencia/hallazgo-01-b-gastos-despues.png)

---

## 2. El Dashboard duplica saldos de cuentas con jerarquía padre/hija al calcular "Balance total" (causa raíz confirmada)

**Severidad:** 🔴 Alta

**Descripción:**
La cuenta de pruebas tiene una jerarquía real de cuentas: "Banco Persona" (tipo "Otro") es cuenta padre de "Tarjeta de Credito" (tipo "Crédito"), que a su vez es padre de "Cuenta corriente" (tipo "Cuenta Corriente"); "Efectivo" es una cuenta independiente sin jerarquía. Esta estructura se confirmó tanto visualmente en la pantalla "Cuentas" (que renderiza la jerarquía con indentación y conectores) como en la respuesta de la API: al crear una transacción, el objeto `account` devuelto por `POST /api/transactions` incluye un campo `parentId` (ej. `"parentId":"0ba5cc2d-3254-43c0-8207-ec1b9fe0e242"` para "Cuenta corriente").

El modelo de datos hace *rollup* de saldos hacia arriba en la jerarquía: cada transacción sobre una cuenta hija se refleja también en el saldo mostrado de sus cuentas ancestras. Se verificó de forma reproducible: al crear un Ingreso de USD 18 sobre "Cuenta corriente" (hoja del árbol), tanto "Cuenta corriente" como su padre "Tarjeta de Credito" aumentaron en exactamente USD 18 cada una (de 192,50 → 210,50 y de 182,50 → 200,50 respectivamente), es decir, el mismo monto se sumó dos veces a dos niveles distintos de la jerarquía.

Esto por sí solo es un diseño de agregación válido (común en un plan de cuentas jerárquico, donde una cuenta padre "resume" a sus hijas). El bug está en cómo el **Dashboard** consume esos saldos ya agregados:

- La pantalla "Cuentas" calcula su "Balance total en USD" sumando únicamente las cuentas de nivel raíz (Banco Persona, que ya trae rolled-up el saldo de todas sus descendientes, + Efectivo): 200,50 + 15,00 = **USD 215,50**. Este número es matemáticamente correcto.
- El Dashboard, en cambio, ni siquiera lista la cuenta raíz "Banco Persona" entre las "Cuentas activas" — muestra "Tarjeta de Credito", "Cuenta corriente" y "Efectivo" como si fueran cuentas independientes al mismo nivel, y calcula "Balance total" sumando los tres saldos ya-agregados: 200,50 + 210,50 + 15,00 = **USD 426,00**. Este cálculo cuenta el dinero de "Cuenta corriente" dos veces (una directamente, y otra vez incluido dentro del rollup de "Tarjeta de Credito"), e ignora por completo que "Banco Persona" es el verdadero nodo raíz.

La diferencia entre ambas pantallas para los mismos datos (USD 215,50 vs. USD 426,00) es la evidencia directa del bug, y explica el hallazgo original de esta sesión de testing (con otros montos: suma de cuentas individuales en USD 50,00 vs. "Balance total en USD" en USD 20,00 mostrados en la misma pantalla "Cuentas" — inconsistencia que apunta al mismo origen: una lógica de agregación que no es consistente entre vistas ni respeta la jerarquía de cuentas de forma uniforme).

**Pasos para reproducir (verificado el 18/07/2026 con acceso en vivo a la app):**
1. Loguearse con una cuenta que tenga la jerarquía "Banco Persona" > "Tarjeta de Credito" > "Cuenta corriente" (más "Efectivo" como cuenta independiente).
2. Ir a "Cuentas" y anotar el "Balance total en USD" del encabezado (ej. USD 215,50) y el saldo de cada cuenta.
3. Ir al Dashboard y anotar el "Balance total" y la suma de los saldos de las cards en "Cuentas activas".
4. Comparar: el Dashboard no incluye "Banco Persona" en la lista y su "Balance total" no coincide con el "Balance total en USD" de la pantalla "Cuentas".
5. Crear un Ingreso de un monto conocido (ej. USD 18) sobre "Cuenta corriente" y confirmar que tanto "Cuenta corriente" como "Tarjeta de Credito" (su padre) aumentan en ese mismo monto, duplicando el impacto en la suma que hace el Dashboard.

**Resultado esperado:**
"Balance total" debería calcularse de forma consistente en toda la app — sumando únicamente cuentas de nivel raíz (ya que su saldo incluye el rollup de sus descendientes) — y debería coincidir siempre con el "Balance total en USD" de la pantalla "Cuentas". La lista "Cuentas activas" del Dashboard debería incluir todas las cuentas raíz, incluida "Banco Persona".

**Resultado actual:**
- El Dashboard omite la cuenta raíz "Banco Persona" de "Cuentas activas".
- El "Balance total" del Dashboard suma cuentas de distintos niveles de la jerarquía como si fueran independientes, duplicando el saldo de las cuentas hijas (USD 426,00 calculado vs. USD 215,50 real).

**Evidencia:**
![Pantalla Cuentas mostrando la jerarquía Banco Persona > Tarjeta de Credito > Cuenta corriente, más Efectivo, y el Balance total en USD](evidencia/hallazgo-02-cuentas.png)

Payload y respuesta reales de `POST /api/transactions` (capturados en vivo el 18/07/2026), donde se ve el `parentId` de la cuenta:
```json
// Request body
{"type":"INCOME","amount":18,"currency":"USD","date":"2026-07-18","description":"","accountId":"b799da10-42d3-4362-b2f9-3b56d8d52778","notes":""}

// Response (201) — nótese account.parentId
{"id":"503747d2-...","type":"INCOME","amount":"18","accountId":"b799da10-...",
 "account":{"id":"b799da10-...","parentId":"0ba5cc2d-3254-43c0-8207-ec1b9fe0e242","name":"Cuenta corriente","type":"CHECKING", ...}}
```

**Nota:** este hallazgo reemplaza y confirma la causa raíz de la versión anterior de este reporte (que había registrado la inconsistencia pero no había podido determinar su origen). Se recomienda: (a) que el Dashboard calcule "Balance total" sumando solo cuentas raíz, igual que la pantalla "Cuentas", y (b) que "Cuentas activas" muestre la jerarquía completa (o al menos incluya las cuentas raíz) en lugar de una lista plana de un subconjunto de cuentas.

---

## 3. Registro exitoso con email de dominio inexistente (cuenta queda inutilizable)

**Severidad:** 🟠 Media

**Descripción:**
El formulario de registro solo valida el formato sintáctico del email (regla estándar `usuario@dominio.tld`), sin ningún control adicional sobre la plausibilidad del dominio. Es posible registrarse con un email con un error de tipeo en el dominio (por ejemplo `usuario@gmail.col` en lugar de `.com`), y el sistema crea la cuenta exitosamente indicando que se envió un correo de verificación. Como ese dominio no existe, el correo nunca llega, y la cuenta queda en un estado sin salida: no se puede iniciar sesión (email no verificado), no se puede volver a registrar ese mismo email (ya está en uso), y no hay ninguna opción visible para reenviar el correo de verificación o corregir el email.

**Pasos para reproducir:**
1. Ir a la pantalla de login, pestaña "Registrarse".
2. Tildar el checkbox de Términos y Condiciones.
3. Completar Nombre, Apellido, Email = `nombre@gmail.col` (dominio con typo, sintaxis válida pero dominio inexistente), Contraseña y Repetir contraseña válidas (8+ caracteres, coincidentes).
4. Click en "Crear cuenta".
5. Intentar iniciar sesión con ese mismo email y contraseña.
6. Intentar registrarse de nuevo con el mismo email.

**Resultado esperado:**
Idealmente el sistema debería advertir sobre dominios de email poco comunes, o al menos ofrecer alguna vía de recuperación (reenviar verificación, editar el email antes de verificar, eliminar la cuenta y reintentar).

**Resultado actual:**
- Paso 4: la cuenta se crea sin ninguna advertencia ("Cuenta creada. Revisá tu email para verificar tu cuenta.").
- Paso 5: login rechazado con el mensaje genérico "Email o contraseña incorrectos, o email no verificado.", sin opción de reenviar verificación.
- Paso 6: se rechaza con "El email ya está registrado", confirmando que la cuenta quedó persistida.
- Resultado: cuenta permanentemente inutilizable, sin ninguna vía de recuperación visible para el usuario.

**Evidencia:**
![Mensaje "Cuenta creada. Revisá tu email para verificar tu cuenta." tras registrarse con un email de dominio inexistente](evidencia/hallazgo-03-a-registro-exitoso.png)
![Intento de login con esa cuenta mostrando el mensaje genérico de error](evidencia/hallazgo-03-b-login-fallido.png)
![Intento de re-registro con el mismo email mostrando "El email ya está registrado"](evidencia/hallazgo-03-c-email-duplicado.png)

---

## 4. Mensaje de error obsoleto en el formulario de Registro

**Severidad:** 🟠 Media

**Descripción:**
Si se envía el formulario de registro con un error de validación de backend (por ejemplo, contraseña de menos de 8 caracteres) y luego, sin recargar la página, se vacían los campos y se reenvía el formulario, el banner de error del intento anterior permanece visible en pantalla en lugar de limpiarse antes de mostrar el estado de validación actual.

**Pasos para reproducir:**
1. Ir a login → pestaña "Registrarse", tildar checkbox de T&C.
2. Completar el formulario con una contraseña de menos de 8 caracteres y enviar → aparece el error "La contraseña debe tener al menos 8 caracteres".
3. Sin recargar la página, borrar todos los campos y hacer click en "Crear cuenta" nuevamente.

**Resultado esperado:**
El mensaje de error debería limpiarse antes de procesar el nuevo intento de envío, mostrando únicamente el estado correspondiente a la validación actual.

**Resultado actual:**
El mensaje "La contraseña debe tener al menos 8 caracteres" (correspondiente al intento anterior) permanece visible en pantalla, sin relación con el estado actual del formulario (campos vacíos).

**Evidencia:**
![Formulario de registro vacío mostrando todavía el mensaje de error del intento anterior](evidencia/hallazgo-04-error-obsoleto.png)

---

## 5. El frontend descarta el mensaje de error específico que sí devuelve el backend al registrar un monto de 0

**Severidad:** 🟠 Media

**Descripción:**
El campo "Monto" del formulario de nueva transacción tiene una validación nativa (HTML5, `min="0"`) cuyo propio mensaje indica "El valor debe ser superior o igual a 0", permitiendo explícitamente el valor 0. Al enviar el formulario con Monto = 0, se interceptó en vivo la request real (`POST /api/transactions`, ver evidencia) y se confirmó que el **backend sí devuelve un mensaje específico y correcto**:

```json
// Request
{"type":"EXPENSE","amount":0,"currency":"USD","date":"2026-07-18","description":"","accountId":"...","notes":""}

// Response — 400 Bad Request
{"message":["amount must be a positive number"],"error":"Bad Request","statusCode":400}
```

El problema, entonces, no es la falta de un mensaje específico en el backend (como se había asumido inicialmente), sino que el **frontend descarta ese mensaje** y en su lugar siempre muestra el texto genérico "Error al guardar. Revisá los datos.", sin importar qué haya devuelto la API. Esto sugiere que el manejo de errores del formulario no está leyendo el campo `message` de la respuesta de error, o lo hace solo para algunos casos y no para errores de validación de `class-validator` (que devuelven `message` como array de strings, como en este caso).

**Pasos para reproducir:**
1. Dashboard → botón "+" → "Transacción" → pestaña "Gasto".
2. Cuenta origen = "Cuenta corriente", Monto = 0, Fecha = hoy.
3. Click en "Guardar".
4. (Para confirmar la causa raíz) Abrir las DevTools → Network antes del paso 3 e inspeccionar la respuesta de `POST /api/transactions`: el body ya trae el mensaje "amount must be a positive number", que la UI no muestra.

**Resultado esperado:**
El frontend debería mostrar el mensaje específico que ya devuelve el backend (traducido si corresponde, ej. "El monto debe ser mayor a 0"), en vez de reemplazarlo por un texto genérico. Idealmente el frontend también debería impedir el envío antes de llegar al backend (ajustando el mínimo del input a `min="0.01"`).

**Resultado actual:**
Se muestra el mensaje genérico "Error al guardar. Revisá los datos.", a pesar de que la respuesta HTTP 400 ya contiene el texto correcto y específico ("amount must be a positive number").

**Evidencia:**
![Formulario de transacción con Monto = 0 y el mensaje "Error al guardar. Revisá los datos."](evidencia/hallazgo-05-monto-cero.png)

Payload y respuesta reales capturados en vivo el 18/07/2026 (ver JSON arriba) — se ve que la respuesta 400 sí trae `message`, y la UI no lo usa.

---

## 6. Desalineación visual en el dropdown de selección de cuenta

**Severidad:** 🟠 Media

**Descripción:**
En el selector desplegable con buscador de "Cuenta origen" (formulario de nueva transacción), el ítem "Efectivo" se muestra con una sangría/espaciado distinto al de "Cuenta corriente" y "Tarjeta de Crédito", dando la apariencia de una lista mal alineada.

*Nota de proceso: inicialmente se había reportado el mismo patrón también en el selector de "Categoría", pero al explorar la pantalla "Categorías" se confirmó que esa lista tiene una jerarquía real de categorías padre/subcategoría (ej. "Vivienda" se expande en "Agua", "Arriendo", "Electricidad", etc.), por lo que la sangría observada ahí corresponde a subcategorías anidadas correctamente y no a un bug. Se corrige el alcance de este hallazgo para dejar solo el caso confirmado del selector de cuentas, que no tiene ninguna jerarquía que justifique la diferencia de alineación.*

**Pasos para reproducir:**
1. Dashboard → "+" → "Transacción".
2. Abrir el dropdown de "Cuenta origen" y observar la alineación de los ítems: "Efectivo" aparece corrido hacia la izquierda respecto a los otros dos.

**Resultado esperado:**
Todos los ítems de la lista desplegable de cuentas deberían tener el mismo padding/sangría.

**Resultado actual:**
"Efectivo" aparece desalineado respecto a "Cuenta corriente" y "Tarjeta de Crédito".

**Evidencia:**
![Dropdown de "Cuenta origen" con "Efectivo" desalineado respecto a las otras dos cuentas](evidencia/hallazgo-06-dropdown-cuenta.png)

---

## 7. Numeración incorrecta en los Términos y Condiciones

**Severidad:** 🟢 Baja

**Descripción:**
En la página de Términos y Condiciones, la numeración de secciones salta de "8. Modelo de negocio y precios" directamente a "10. Modificaciones a los términos", sin que exista una sección "9".

**Pasos para reproducir:**
1. Login → pestaña "Registrarse" → click en el link "términos y condiciones".
2. Leer la numeración de las secciones del documento.

**Resultado esperado:**
La numeración debería ser correlativa sin saltos.

**Resultado actual:**
Falta la sección 9 (o el título nunca fue numerado correctamente).

**Evidencia:**
Este hallazgo se detectó a partir del texto completo de la página de Términos y Condiciones (copiado directamente, no capturado como imagen). Si se desea evidencia visual, agregar una captura de pantalla de la sección 8-10 como `evidencia/hallazgo-07-terminos.png`.

---

## 8. Inconsistencia de branding entre la aplicación y el email transaccional

**Severidad:** 🟢 Baja

**Descripción:**
La interfaz web utiliza consistentemente la marca "mac capital" (logo, textos, título de página). El email de verificación de cuenta, en cambio, usa el asunto "Verificá tu cuenta — Finance Tracker", un nombre de producto distinto que no aparece en ningún lugar de la interfaz web.

**Pasos para reproducir:**
1. Registrarse con un email real y accesible.
2. Revisar el asunto y remitente del correo de verificación recibido.
3. Comparar el nombre de marca/producto usado ahí contra el usado en toda la interfaz web.

**Resultado esperado:**
El nombre de marca debería ser consistente entre la aplicación web y las comunicaciones por email.

**Resultado actual:**
El email usa "Finance Tracker" mientras la web usa "mac capital".

**Evidencia:**
![Email de verificación con asunto "Verificá tu cuenta — Finance Tracker"](evidencia/hallazgo-08-email-branding.png)

---

## 9. Sin confirmación visual al verificar el email

**Severidad:** 🟢 Baja

**Descripción:**
Al hacer click en el botón "Verificar mi email" del correo de verificación, la aplicación redirige a la pantalla de login sin mostrar ningún mensaje de confirmación (éxito o error) sobre el resultado de la verificación.

**Pasos para reproducir:**
1. Registrarse con un email real y accesible.
2. Abrir el correo "Verificá tu cuenta — Finance Tracker" y hacer click en "Verificar mi email".
3. Observar la pantalla resultante.

**Resultado esperado:**
Debería mostrarse un mensaje confirmando que la cuenta fue verificada correctamente (o informando un error, si el link fuera inválido o hubiera expirado).

**Resultado actual:**
Redirige a `/login` sin ningún mensaje o indicador visual del resultado.

**Evidencia:**
![Pantalla de login tras hacer click en "Verificar mi email", sin mensaje de confirmación](evidencia/hallazgo-09-sin-confirmacion.png)

---

## 10. Label "Moneda del gasto" no se adapta al tipo de transacción

**Severidad:** 🟢 Baja

**Descripción:**
En el formulario de nueva transacción, el campo de selección de moneda muestra siempre el label "Moneda del gasto", independientemente de la pestaña activa. Se confirmó en las pestañas "Ingreso" y "Transferencia", donde el texto no tiene sentido en ese contexto.

**Pasos para reproducir:**
1. Dashboard → "+" → "Transacción".
2. Click en la pestaña "Ingreso" o "Transferencia".
3. Observar el label sobre el selector de moneda.

**Resultado esperado:**
El label debería adaptarse al tipo de transacción seleccionada (ej. "Moneda del ingreso", o un texto neutro como "Moneda").

**Resultado actual:**
Siempre muestra "Moneda del gasto", en las 3 pestañas.

**Evidencia:**
![Pestaña "Ingreso" mostrando el label "Moneda del gasto"](evidencia/hallazgo-10-a-ingreso.png)
![Pestaña "Transferencia" mostrando el mismo label "Moneda del gasto"](evidencia/hallazgo-10-b-transferencia.png)

---

## 11. `POST /api/transactions` con un `accountId` inexistente responde 500 en vez de un error controlado

**Severidad:** 🟢 Baja

**Descripción:**
Detectado el 18/07/2026 automatizando la Opción B (API) del challenge. Al enviar un `accountId` con formato UUID válido pero que no corresponde a ninguna cuenta real, el backend no devuelve un 400 (Bad Request) ni un 404 (Not Found) como sería esperable, sino un 500 (Internal Server Error) genérico — compatible con una violación de foreign key sin capturar en el ORM/base de datos, en vez de una validación explícita de que la cuenta exista y pertenezca al usuario antes del insert.

**Pasos para reproducir:**
1. Autenticarse y obtener el `apiToken` (ver `automation/README.md`, sección Opción B).
2. `POST /api/transactions` con `accountId: "00000000-0000-0000-0000-000000000000"` (u otro UUID inexistente) y el resto de los campos válidos.

**Resultado esperado:**
400 Bad Request o 404 Not Found, con un mensaje que indique que la cuenta no existe o no pertenece al usuario.

**Resultado actual:**
`{"statusCode":500,"message":"Internal server error"}`.

**Evidencia:** capturado en vivo el 18/07/2026 (ver `automation/tests/api/transactions.api.spec.js`, test "accountId inexistente no debe crear la transacción silenciosamente").

**Nota:** severidad baja porque no es explotable de forma evidente ni bloquea el uso normal (un usuario real nunca envía un `accountId` que no eligió de su propio selector), pero un 500 no controlado en producción es una señal de manejo de errores incompleto que vale la pena revisar.

---

## Notas adicionales (observaciones menores y comportamientos verificados)

- **Typo de contenido:** en el Dashboard, la cuenta "Tarjeta de Credito" no lleva tilde (debería ser "Crédito"). Severidad baja, no incluido como hallazgo separado.
- **Preview de cuotas con valor inválido:** en el formulario "Nuevo gasto en cuotas", al ingresar "Cantidad de cuotas" = 0 (valor inválido, el mínimo real es 2), el texto de vista previa calcula igual como si fuera 1 cuota, en lugar de reflejar el valor ingresado o esperar a un valor válido. No llega a guardarse gracias a la validación posterior, pero es información engañosa mientras se completa el formulario.
- **Mensaje de error de login ambiguo (no reportado como bug):** el mensaje "Email o contraseña incorrectos, o email no verificado." combina tres causas distintas en un solo texto. Es una práctica de seguridad razonable (evita revelar si un email existe o no en el sistema), aunque genera cierta ambigüedad para el usuario legítimo.
- **Comportamientos verificados como correctos:** validación de contraseñas no coincidentes, validación de contraseña corta, validación de email duplicado, deshabilitación de botones hasta aceptar T&C, exclusión automática de la cuenta origen en el selector de cuenta destino de una transferencia, sincronización automática de la moneda según la cuenta seleccionada, y el flujo completo de alta de gasto en cuotas con un valor válido (2 cuotas).
