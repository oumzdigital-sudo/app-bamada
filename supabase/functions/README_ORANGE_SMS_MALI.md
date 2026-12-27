# Orange SMS Mali API (+223) — Guía de configuración

Esta integración envía y verifica códigos SMS OTP de 6 cifras **exclusivamente desde servidor** mediante dos **Supabase Edge Functions** (`send-sms-otp` y `verify-sms-otp`) y una tabla privada (`public.sms_otps`) con **RLS bloqueado al público**.

> **Importante:** Nunca coloques claves de Orange (`CLIENT_ID`, `CLIENT_SECRET`) ni `SUPABASE_SERVICE_ROLE_KEY` en variables `VITE_*` del frontend.

---

## 1. Crear la app en Orange Developer
1. Entra en [https://developer.orange.com/](https://developer.orange.com/) y crea una cuenta o inicia sesión.
2. Ve a **My apps → Create a new app**.
3. Dale un nombre (por ejemplo, `Bamada Mali OTP`) y guárdala.
4. Copia **Client ID** y **Client Secret** (no los compartas ni los subas a Git).

## 2. Activar SMS Mali y comprar un paquete
1. Dentro de tu app en Orange Developer, busca **SMS** → **SMS Mali** y suscríbete al producto.
2. En el portal comercial / self-care de Orange Developer Mali, **compra un paquete de SMS** (los SMS reales en producción no funcionan sin saldo activo).
3. **TODO — Confirmar con Orange Mali:**
   - El `senderAddress` exacto asignado a tu contrato (ej.: `+2230000` o tu código corto oficial).
   - Si deseas mostrar un nombre alfanumérico (`senderName`, máximo 11 caracteres, ej.: `BAMADA`), solicita su validación previa en Orange Mali.
   - Confirma que tu contrato utiliza `https://api.orange.com/oauth/v3/token` y `https://api.orange.com/smsmessaging/v1/outbound/{senderAddress}/requests`.

## 3. Ejecutar la migración SQL en Supabase
En el **SQL Editor** de tu proyecto Supabase, ejecuta el archivo:
```
supabase/migrations/20261226_create_sms_otps.sql
```
Esto crea `public.sms_otps` con:
- Validación estricta de números móviles de Malí (`+223[56789]XXXXXXX`).
- Hash SHA-256 con salt único por código (nunca guarda el código en texto plano).
- RLS activado y forzado (`FORCE ROW LEVEL SECURITY`) **sin acceso para `anon` ni `authenticated`**.
- Función opcional `public.cleanup_expired_sms_otps()` para limpiar códigos de más de 24 h (puedes programarla con `pg_cron`).

## 4. Configurar los secretos en el servidor (Supabase)
Desde la terminal con la CLI de Supabase (sin comillas reales en el repo):

```bash
supabase secrets set \
  ORANGE_SMS_CLIENT_ID="tu_client_id" \
  ORANGE_SMS_CLIENT_SECRET="tu_client_secret" \
  ORANGE_SMS_SENDER="2230000" \
  ORANGE_SMS_SENDER_NAME="BAMADA" \
  OTP_PEPPER="$(openssl rand -hex 32)" \
  ALLOWED_ORIGIN="https://tu-dominio-de-produccion.com"
```

> `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` los inyecta Supabase automáticamente en las Edge Functions.
> `OTP_PEPPER` debe ser el mismo para `send-sms-otp` y `verify-sms-otp` (ya que comparten los secretos del proyecto).

## 5. Desplegar las Edge Functions
```bash
supabase functions deploy send-sms-otp --no-verify-jwt
supabase functions deploy verify-sms-otp --no-verify-jwt
```

## 6. Conectar el frontend (solo URL pública)
En tu entorno del frontend (`.env` / variables de entorno del hosting), añade **únicamente** la URL pública de tus funciones:

```env
VITE_SMS_EDGE_FUNCTION_URL="https://<tu-project-ref>.supabase.co/functions/v1"
```

No añadas ninguna clave secreta de Orange al frontend.

---

## Seguridad incluida
- Código OTP de 6 cifras generado con `crypto.getRandomValues` (sin sesgo modular).
- Guardado **únicamente hasheado** (SHA-256 + salt aleatoria por OTP + `OTP_PEPPER`).
- Caducidad de **5 minutos**.
- Máximo **5 intentos** por código (incremento condicional antes de comparar hash + comparación en tiempo constante).
- Reenvío bloqueado durante **60 segundos** por número.
- Límites por **número** (5/hora, 10/día) y por **IP hasheada** (10/hora, 30/día).
- Consumo de un solo uso (`status = 'verified'`).
- **TODO opcional:** Si quieres convertir la verificación OTP en un inicio de sesión automático (Firebase Auth Custom Token o sesión firmada), añade un secreto de firma en servidor (ej. `OTP_VERIFY_TOKEN_SECRET`) en `verify-sms-otp` — nunca valides sesiones solo en el navegador.

---

## Résumé rapide (FR)
1. Créez une application sur **Orange Developer** et abonnez-vous à **SMS Mali**.
2. Achetez un pack SMS et confirmez `senderAddress` / `senderName` auprès d'Orange Mali.
3. Exécutez `supabase/migrations/20261226_create_sms_otps.sql` dans Supabase SQL Editor.
4. Définissez les secrets serveur (`ORANGE_SMS_CLIENT_ID`, `ORANGE_SMS_CLIENT_SECRET`, `ORANGE_SMS_SENDER`, `OTP_PEPPER`, `ALLOWED_ORIGIN`) avec `supabase secrets set`.
5. Déployez `send-sms-otp` et `verify-sms-otp`, puis définissez uniquement `VITE_SMS_EDGE_FUNCTION_URL` côté frontend.
