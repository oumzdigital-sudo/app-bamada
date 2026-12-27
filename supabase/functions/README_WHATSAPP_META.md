# WhatsApp Business Cloud API (Meta) — Guía de configuración OTP (+223)

Esta integración envía códigos OTP de 6 cifras por **WhatsApp** desde el servidor mediante la Supabase Edge Function `send-whatsapp-otp` y verifica el código reutilizando `verify-sms-otp` y la misma tabla privada `public.sms_otps` (RLS cerrado al público).

> **Importante:** Nunca pongas `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` ni `WHATSAPP_OTP_TEMPLATE` en variables `VITE_*` del frontend.

---

## 1. Crear la app en Meta for Developers
1. Entra en [https://developers.facebook.com/apps/](https://developers.facebook.com/apps/) e inicia sesión.
2. Haz clic en **Create App** (Crear app).
3. Selecciona el caso de uso **Other** → tipo **Business** (Negocio).
4. Pon un nombre (ej.: `Bamada OTP Mali`), elige tu correo de contacto y vincula tu cuenta comercial (**Meta Business Portfolio** / Business Manager).

## 2. Añadir el producto WhatsApp
1. Dentro del panel de la app, busca **WhatsApp** y pulsa **Set up** (Configurar).
2. Meta creará un número de prueba temporal para hacer pruebas iniciales en **WhatsApp → API Setup**.

## 3. Registrar tu número de WhatsApp Business
1. En **WhatsApp → API Setup** (o en **WhatsApp Manager → Phone Numbers**), pulsa **Add phone number**.
2. Introduce el nombre visible (ej.: `Bamada`), categoría de transporte/servicios y el número de teléfono real que **no** esté siendo usado en la app móvil normal de WhatsApp.
3. Confirma el código de verificación recibido por SMS o llamada.
4. Añade un método de pago en **Meta Business Suite → Billing** (requerido para enviar plantillas en producción).

## 4. Crear la plantilla de autenticación en francés
1. Ve a **WhatsApp Manager → Message templates → Create template**.
2. Elige:
   - **Category:** `Authentication`
   - **Name:** `bamada_otp_fr` (solo minúsculas, números y `_`; es el valor de `WHATSAPP_OTP_TEMPLATE`)
   - **Language:** `French (fr)`
3. Activa la opción recomendada **Copy code** (Copiar código) y establece caducidad de **5 minutes** en la advertencia de seguridad.
4. Envía a revisión y espera a que el estado pase a **Approved** (Aprobada).
   - *Nota:* Si creas una plantilla **sin** botón de copiar código, configura `WHATSAPP_OTP_INCLUDE_BUTTON="false"` en Supabase.

## 5. Obtener el token permanente y el Phone Number ID
- **Phone Number ID:** En **Meta for Developers → WhatsApp → API Setup**, copia el identificador numérico **Phone number ID** (no confundas con el número `+223...` ni con el WABA ID).
- **Token permanente (System User):**
  1. Ve a **Meta Business Settings → Users → System users → Add**.
  2. Crea un usuario de sistema (ej.: `bamada-otp-server`) con rol **Admin**.
  3. Pulsa **Add assets** → selecciona tu **App** (control total / enviar mensajes) y tu **WhatsApp Account** (Full control).
  4. Pulsa **Generate new token** → selecciona tu app, caducidad **Never** (Permanente) y marca los permisos:
     - `whatsapp_business_messaging`
     - `whatsapp_business_management`
  5. Copia el token una sola vez y guárdalo de forma segura.

## 6. Ejecutar migraciones SQL y cargar secretos en Supabase
Primero ejecuta en el **SQL Editor** de Supabase:
1. `supabase/migrations/20261226_create_sms_otps.sql` (si no la ejecutaste ya)
2. `supabase/migrations/20261226_add_channel_to_sms_otps.sql`
3. `supabase/migrations/20261226_create_registered_phones.sql` *(garantiza que solo números `+223` registrados en la base de datos puedan recibir/verificar códigos OTP)*

Después carga los secretos desde la terminal con Supabase CLI (nunca en el frontend):

```bash
supabase secrets set \
  WHATSAPP_ACCESS_TOKEN="tu_token_permanente_de_sistema" \
  WHATSAPP_PHONE_NUMBER_ID="tu_phone_number_id_numerico" \
  WHATSAPP_OTP_TEMPLATE="bamada_otp_fr" \
  WHATSAPP_OTP_TEMPLATE_LANG="fr" \
  WHATSAPP_OTP_INCLUDE_BUTTON="true" \
  WHATSAPP_API_VERSION="v21.0" \
  FIREBASE_PROJECT_ID="impressive-way-bjlsj" \
  OTP_PEPPER="$(openssl rand -hex 32)" \
  ALLOWED_ORIGIN="https://tu-dominio-de-produccion.com"
```

> Si ya habías configurado `OTP_PEPPER` para SMS, reutiliza el **mismo** valor para que `verify-sms-otp`, `send-whatsapp-otp`, `send-sms-otp` y `register-phone-index` compartan el mismo hash.

## 7. Desplegar las Edge Functions
```bash
supabase functions deploy register-phone-index --no-verify-jwt
supabase functions deploy send-whatsapp-otp --no-verify-jwt
supabase functions deploy verify-sms-otp --no-verify-jwt
```

En el frontend define **solo** la URL pública de las funciones:
```env
VITE_SMS_EDGE_FUNCTION_URL="https://<tu-project-ref>.supabase.co/functions/v1"
```

Cuando un usuario se registra o actualiza su teléfono `+223`, la app sincroniza automáticamente su número en `public.registered_phones` mediante `register-phone-index` (verificando su token de Firebase Auth). Ningún número no registrado recibirá código OTP.

Cuando en el futuro tengas la SIM y el paquete Orange SMS Mali activos, añade `VITE_ORANGE_SMS_ENABLED="true"` para habilitar la opción secundaria de SMS.

---

## Résumé rapide (FR)
1. Créez une app **Business** sur **Meta for Developers** et ajoutez le produit **WhatsApp**.
2. Enregistrez votre numéro professionnel et ajoutez un moyen de paiement dans Meta Business Suite.
3. Créez un modèle de catégorie **Authentication** en **français** (ex. `bamada_otp_fr`) avec le bouton **Copy code**, puis attendez l'approbation.
4. Récupérez le **Phone Number ID** et générez un **jeton permanent (System User)** avec `whatsapp_business_messaging`.
5. Exécutez les deux migrations SQL, définissez les secrets serveur dans Supabase et déployez `send-whatsapp-otp` et `verify-sms-otp`.
