# Estrategia de Testing — Release a Producción

**Contexto:** mac capital (Finance Tracker) sale a producción mañana. Este documento resume qué priorizaría, qué riesgos me preocupan más, qué dejaría fuera si el tiempo apremia, y qué automatizaría primero, en base a lo relevado durante el testing exploratorio (ver `bugs/bug-report.md`).

---

## 1. Qué funcionalidades probaría sí o sí antes del release

Antes de liberar esta aplicación priorizaría tres bloques, en este orden:

**Autenticación de punta a punta.** Login, registro y verificación de email son la puerta de entrada a todo lo demás — si un usuario no puede crear una cuenta y verificarla, no llega a usar el producto. Durante la exploración encontré que una cuenta registrada con un email mal escrito queda completamente atrapada, sin login posible, sin poder re-registrarse, y sin ninguna opción de recuperación. Este es exactamente el tipo de bug que conviene atrapar antes del release, porque afecta la primera impresión del producto y genera tickets de soporte que se podrían evitar con una validación de dominio más estricta o, como mínimo, un botón de "reenviar verificación" visible en el login.

**Alta de transacciones y su impacto en los balances.** Es el corazón del producto: un finance tracker que registra mal un movimiento de dinero pierde la confianza del usuario de inmediato. Probaría exhaustivamente los tres tipos (Gasto, Ingreso, Transferencia), con foco particular en que los números del Dashboard (Balance total, balance por cuenta, Ingresos del mes, Gastos del mes) queden siempre consistentes entre sí inmediatamente después de guardar. Durante la exploración detecté que "Gastos del mes" tarda en reflejar un gasto recién creado mientras el resto de las cifras ya se actualizaron — esto, en una app financiera, es de los riesgos más serios que se pueden liberar a producción.

**Persistencia y recuperación de datos, y consistencia entre pantallas.** Que las transacciones creadas efectivamente aparezcan en el listado de "Transacciones", que sobrevivan a un refresh de página, y que el estado de las cuentas (saldos) sea el mismo si el usuario cierra sesión y vuelve a entrar. Sumado a esto, verificaría explícitamente que la suma de los saldos individuales en "Cuentas" coincida siempre con el "Balance total" mostrado ahí mismo: durante la exploración encontramos una sesión donde esa suma no cerraba (USD 50 sumando las cuentas individuales contra USD 20 de "Balance total"), y apareció una cuenta ("Banco Persona") que no habíamos creado explícitamente. No llegamos a aislar la causa raíz, pero es justamente el tipo de discrepancia que un chequeo automatizado simple (sumar cuentas vs. leer el total) puede atrapar antes de que llegue a producción.

Como prueba de humo adicional, verificaría que el flujo de "En cuotas" y "Recurrente" al menos permitan crear un registro válido sin errores (ya vimos que el camino feliz de cuotas funciona), sin necesidad de agotar todos sus edge cases todavía.

## 2. Qué riesgos considero más importantes

El riesgo que más me preocupa es la **integridad de los datos financieros mostrados**. No es un bug puntual: encontramos dos evidencias independientes de que los agregados pueden desincronizarse entre sí — la demora de "Gastos del mes" en el Dashboard, y una sesión donde la suma de los saldos individuales en "Cuentas" (USD 50) no coincidía con el "Balance total" mostrado en la misma pantalla (USD 20), junto con la aparición de una cuenta ("Banco Persona") que no habíamos creado a propósito. Dos síntomas distintos apuntando al mismo tipo de problema —agregados que no reflejan fielmente los datos de base— sugieren que el riesgo no está aislado a una pantalla, sino que puede estar en cómo se calculan los totales en general. En una app cuyo único propósito es ayudar al usuario a confiar en sus números, esto es lo más importante a resolver antes de un release.

*Actualización 18/07/2026:* con acceso en vivo a la app se pudo confirmar la causa raíz exacta de este segundo síntoma (ver `bugs/bug-report.md`, hallazgo #2): "Banco Persona" no es una cuenta fantasma, sino una cuenta raíz real de una jerarquía padre/hija (Banco Persona > Tarjeta de Credito > Cuenta corriente) que el backend agrega correctamente por rollup, pero que el Dashboard suma mal — cuenta el saldo de las cuentas hijas dos veces y ni siquiera lista la cuenta raíz. Esto no cambia la prioridad del riesgo, la refuerza: confirma que el problema es sistémico en la lógica de agregación del Dashboard (no un evento aislado ni datos corruptos), y da una pista concreta y accionable para el fix (sumar solo cuentas de nivel raíz, igual que ya lo hace correctamente la pantalla "Cuentas").

El segundo riesgo es la **experiencia de recuperación de errores**: varios de los hallazgos (mensaje de error genérico "Revisá los datos", mensaje de login que combina tres causas distintas, falta de opción de reenviar verificación) tienen en común que cuando algo sale mal, el usuario se queda sin una salida clara. Esto no bloquea el uso normal de la app, pero sí puede convertir un usuario frustrado en un usuario perdido, sobre todo en el flujo de onboarding.

El tercer riesgo, más técnico, es la **falta de manejo de moneda entre cuentas**. La app maneja múltiples monedas (vimos CLP y USD) con conversión automática al elegir cuenta; no llegamos a probar a fondo transferencias entre cuentas de distinta moneda ni cómo se calculan los agregados del Dashboard cuando hay cuentas en más de una moneda. Si el cálculo de "Balance total" simplemente suma montos sin convertir, eso sería un bug de severidad crítica que no detectamos porque nuestras cuentas de prueba quedaron todas en USD.

## 3. Qué dejaría fuera si el tiempo fuera limitado

Si tuviera que recortar alcance para llegar al release de mañana, dejaría fuera —no ignorándolos, sino postergándolos a un ciclo inmediato posterior— los hallazgos puramente estéticos o de contenido que no afectan la operación: la desalineación visual en los dropdowns, el label "Moneda del gasto" que no se adapta a cada pestaña, la falta de tilde en "Crédito", la numeración salteada de los Términos y Condiciones, y la inconsistencia de nombre de marca entre la app y el email. Ninguno de estos bloquea a un usuario ni pone en riesgo sus datos; son pulido, no funcionalidad.

También dejaría fuera de esta ronda un testing exhaustivo de las secciones secundarias que no llegamos a explorar en profundidad — Analytics, Importar, Tasas de cambio, Ajustes — limitándome a un smoke test de que cada pantalla carga sin errores, sin invertir tiempo en sus edge cases todavía.

Lo que **no** dejaría fuera, aunque el tiempo apriete, es cualquier cosa que toque el cálculo de balances o el manejo de cuentas/monedas, porque ahí es donde vive el riesgo de negocio real.

## 4. Qué automatizaría primero y por qué

Automatizaría en este orden:

**Primero, el flujo de autenticación (registro, verificación simulada y login).** Es el flujo con más ejecuciones por usuario nuevo, cambia poco de un release a otro, y un test automatizado ahí detecta rápido si alguien rompió el gate de entrada a la aplicación. Es además relativamente fácil de automatizar de punta a punta con Playwright.

**Segundo, el alta de transacción (Gasto / Ingreso / Transferencia) en su camino feliz, con verificación de que el balance resultante sea el esperado — incluyendo un chequeo de reconciliación entre pantallas.** Este es el test de regresión más valioso que se puede tener: si el cálculo de balances se rompe en un futuro release, un test automatizado que compara "balance antes" vs "balance después de guardar X" lo detecta en segundos, sin depender de que un humano note una inconsistencia como las que encontramos manualmente. Sumaría específicamente una aserción que sume los saldos individuales de "Cuentas" y la compare contra el "Balance total" mostrado — un chequeo simple de una línea que hubiera atrapado el bug de "Banco Persona" apenas se hubiera introducido. Este test también serviría como regresión directa del bug de "Gastos del mes" — lo automatizaría de forma que falle si el agregado no se actualiza dentro de un tiempo razonable.

**Tercero, las validaciones negativas del formulario de transacción** (campos vacíos, monto negativo, monto 0), porque son rápidas de automatizar, tienen alta probabilidad de romperse silenciosamente si alguien toca el formulario, y ya sabemos que hay al menos una inconsistencia real ahí entre frontend y backend.

**Si hubiera una capa de API identificable** (la aplicación claramente llama a un backend propio para transacciones, cuentas y autenticación), priorizaría escribir un puñado de tests de API sobre el endpoint de creación de transacciones y el de balances/dashboard, porque son más rápidos y estables que un test end-to-end de UI, y permiten aislar si un problema es del cálculo en el backend o de cómo el frontend lo pinta — que es exactamente la duda que nos quedó abierta con el bug de "Gastos del mes".

Dejaría para más adelante la automatización de flujos secundarios (cuotas, recurrentes, importación, analytics) y de casos puramente visuales, que tienen mejor retorno con revisión manual o testing visual dedicado (ej. captura de screenshots y diff) que con aserciones de Playwright.
