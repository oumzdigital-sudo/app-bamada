import {
  ArrowLeft,
  FileText,
  Lock,
  Mail,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';

export type LegalDocTab = 'privacy' | 'terms' | 'deletion';

interface LegalDocumentModalProps {
  initialTab?: LegalDocTab;
  defaultLocale?: 'fr' | 'es';
  onClose: () => void;
}

const CONTACT_EMAIL = 'oumex29@gmail.com';
const LAST_UPDATED_FR = '26 décembre 2026';
const LAST_UPDATED_ES = '26 de diciembre de 2026';

export function LegalDocumentModal({
  initialTab = 'privacy',
  defaultLocale = 'fr',
  onClose,
}: LegalDocumentModalProps) {
  const [tab, setTab] = useState<LegalDocTab>(initialTab);
  const [locale, setLocale] = useState<'fr' | 'es'>(defaultLocale);
  const isFr = locale === 'fr';

  return (
    <div
      className="pb-safe fixed inset-0 z-[90] flex flex-col bg-[#030A05] text-white"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, rgba(20, 128, 62, 0.42) 0%, rgba(8, 52, 26, 0.45) 36%, rgba(3, 10, 5, 1) 80%)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={isFr ? 'Informations légales Bamada' : 'Información legal de Bamada'}
    >
      {/* Subtle Mali tricolor top accent strip */}
      <div
        aria-hidden="true"
        className="flex h-[3px] w-full shrink-0 opacity-90"
      >
        <span className="flex-1 bg-[#14B53A]" />
        <span className="flex-1 bg-[#FCD116]" />
        <span className="flex-1 bg-[#CE1126]" />
      </div>

      {/* Header */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 pb-3 pt-[max(0.85rem,env(safe-area-inset-top))] backdrop-blur-md">
        <button
          type="button"
          onClick={onClose}
          aria-label={isFr ? 'Fermer' : 'Cerrar'}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <h1 className="truncate text-sm font-extrabold tracking-tight text-white">
            {isFr ? 'Confidentialité & Légal' : 'Privacidad y Legal'}
          </h1>
          <p className="text-[11px] font-medium text-neutral-400">
            Bamada · {isFr ? `Mis à jour le ${LAST_UPDATED_FR}` : `Actualizado el ${LAST_UPDATED_ES}`}
          </p>
        </div>

        <div className="flex shrink-0 rounded-full border border-white/12 bg-white/[0.06] p-0.5">
          <button
            type="button"
            onClick={() => setLocale('fr')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-all ${
              isFr ? 'bg-[#18B84A] text-white shadow-sm' : 'text-neutral-300'
            }`}
          >
            FR
          </button>
          <button
            type="button"
            onClick={() => setLocale('es')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-all ${
              !isFr ? 'bg-[#18B84A] text-white shadow-sm' : 'text-neutral-300'
            }`}
          >
            ES
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="mx-auto w-full max-w-2xl shrink-0 px-4 pt-3">
        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-black/40 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition-all ${
              tab === 'privacy'
                ? 'bg-[#18B84A] text-white shadow-sm'
                : 'text-neutral-300'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{isFr ? 'Confidentialité' : 'Privacidad'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition-all ${
              tab === 'terms'
                ? 'bg-[#18B84A] text-white shadow-sm'
                : 'text-neutral-300'
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{isFr ? 'Conditions' : 'Términos'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('deletion')}
            className="flex h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition-all"
            style={{
              backgroundColor: tab === 'deletion' ? '#18B84A' : 'transparent',
              color: tab === 'deletion' ? '#ffffff' : '#d4d4d4',
            }}
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{isFr ? 'Mes données' : 'Mis datos'}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Legal Content */}
      <main className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 pb-10 pt-4">
        <div className="space-y-4 rounded-[26px] border border-white/12 bg-black/45 p-5 shadow-2xl backdrop-blur-xl">
          {tab === 'privacy' && (
            <div className="space-y-4 text-sm leading-relaxed text-neutral-200">
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-3.5">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#34D399]" />
                <p className="text-xs font-medium text-emerald-100">
                  {isFr
                    ? 'Bamada ne vend jamais vos données personnelles. Les informations sensibles (téléphone, e-mail, documents chauffeur) sont isolées dans des espaces privés et protégées par des règles d’accès strictes.'
                    : 'Bamada nunca vende tus datos personales. La información sensible (teléfono, correo y documentos de conductores) se guarda aislada en espacios privados con reglas de acceso estrictas.'}
                </p>
              </div>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '1. Responsable du traitement' : '1. Responsable del tratamiento'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'Bamada est une plateforme numérique de mobilité dédiée à Bamako (Mali), actuellement en phase pilote et gérée par son équipe fondatrice depuis l’Espagne. Les informations juridiques de la société exploitante seront publiées ici dès l’ouverture commerciale officielle.'
                    : 'Bamada es una plataforma digital de movilidad dedicada a Bamako (Malí), actualmente en fase piloto y gestionada por su titular desde España. Los datos fiscales de la entidad operadora se publicarán en esta sección al iniciar la actividad comercial.'}
                </p>
                <p className="text-xs text-neutral-300">
                  {isFr ? 'Contact confidentialité : ' : 'Contacto de privacidad: '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-bold text-[#6EE7B7] underline"
                  >
                    {CONTACT_EMAIL}
                  </a>
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '2. Données collectées' : '2. Datos que recopilamos'}
                </h2>
                <ul className="list-disc space-y-1 pl-5 text-xs text-neutral-300">
                  <li>
                    {isFr
                      ? 'Compte & identité : nom, prénom, adresse e-mail, numéro de téléphone (+223), rôle (passager ou chauffeur) et photo de profil.'
                      : 'Cuenta e identidad: nombre, apellidos, correo electrónico, número de teléfono (+223), rol (pasajero o conductor) y foto de perfil.'}
                  </li>
                  <li>
                    {isFr
                      ? 'Dossier chauffeur : informations du véhicule (type, marque, modèle, plaque, photo), numéro de permis et photos des pièces d’identité et du permis pour validation.'
                      : 'Expediente del conductor: datos del vehículo (tipo, marca, modelo, matrícula, foto), número de licencia y fotografías del documento de identidad y permiso de conducir para su verificación.'}
                  </li>
                  <li>
                    {isFr
                      ? 'Localisation GPS : position de prise en charge, destination et suivi en temps réel uniquement pour l’exécution et la sécurité des courses actives (et liens de suivi partagés).'
                      : 'Ubicación GPS: punto de recogida, destino y seguimiento en tiempo real únicamente para ejecutar y proteger los viajes activos (y enlaces compartidos por el usuario).'}
                  </li>
                  <li>
                    {isFr
                      ? 'Courses, paiements & messages : historique des trajets, montants en XOF, méthode choisie (espèces, Orange Money, Moov Money, Wave), références de transaction et messages échangés entre passager et chauffeur.'
                      : 'Viajes, pagos y mensajes: historial de trayectos, importes en XOF, método elegido (efectivo, Orange Money, Moov Money, Wave), referencias de pago y mensajes entre pasajero y conductor.'}
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '3. Finalités et vérification' : '3. Finalidades y verificación'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'Vos données servent à : créer et sécuriser votre compte, mettre en relation passagers et chauffeurs vérifiés, envoyer des codes de vérification temporaires (e-mail, WhatsApp Business ou SMS Orange Mali), suivre les courses en direct, gérer le bouton SOS, traiter les paiements et prévenir la fraude.'
                    : 'Tus datos se utilizan para: crear y proteger tu cuenta, conectar pasajeros con conductores verificados, enviar códigos de verificación temporales (correo, WhatsApp Business o SMS Orange Malí), mostrar el viaje en vivo, gestionar el botón SOS, procesar pagos y prevenir el fraude.'}
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '4. Hébergement et prestataires' : '4. Alojamiento y proveedores'}
                </h2>
                <ul className="list-disc space-y-1 pl-5 text-xs text-neutral-300">
                  <li>
                    {isFr
                      ? 'Firebase (Google) : authentification sécurisée et base de données cloud.'
                      : 'Firebase (Google): autenticación segura y base de datos en la nube.'}
                  </li>
                  <li>
                    {isFr
                      ? 'Supabase Edge Functions : traitement côté serveur des codes OTP (hachés et expirant après 5 minutes) et des paiements.'
                      : 'Supabase Edge Functions: procesamiento en servidor de códigos OTP (cifrados con hash y caducidad de 5 minutos) y pagos.'}
                  </li>
                  <li>
                    {isFr
                      ? 'Meta (WhatsApp Business Cloud API) et Orange Mali SMS (lorsque activés) : acheminement strictement technique des codes de vérification.'
                      : 'Meta (WhatsApp Business Cloud API) y Orange Malí SMS (cuando estén activos): entrega estrictamente técnica de códigos de verificación.'}
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '5. Conservation et sécurité' : '5. Conservación y seguridad'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'Les données de compte sont conservées tant que votre compte reste actif, puis supprimées ou anonymisées sur demande. Les codes OTP expirent au bout de 5 minutes. Les documents chauffeur ne sont visibles que par le propriétaire du compte et l’administrateur autorisé.'
                    : 'Los datos de la cuenta se conservan mientras permanezca activa y se eliminan o anonimizan bajo solicitud. Los códigos OTP caducan a los 5 minutos. Los documentos de conductores solo son visibles para el titular y la administración autorizada.'}
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '6. Vos droits (Loi mali n°2013-015 / APDP)' : '6. Tus derechos (Ley de Malí n.º 2013-015 / APDP)'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'Conformément à la loi malienne n°2013-015 relative à la protection des données à caractère personnel (et aux principes du RGPD pour les utilisateurs en Europe), vous disposez d’un droit d’accès, de rectification, d’opposition et de suppression de vos données en écrivant à '
                    : 'Conforme a la ley maliense n.º 2013-015 de protección de datos personales (y a los principios del RGPD para usuarios en Europa), tienes derecho de acceso, rectificación, oposición y supresión escribiendo a '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-bold text-[#6EE7B7] underline"
                  >
                    {CONTACT_EMAIL}
                  </a>
                  .
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '7. Protection des mineurs' : '7. Menores de edad'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'La création d’un compte chauffeur est réservée aux personnes majeures titulaires d’un permis valide. Bamada ne collecte pas sciemment les données d’enfants de moins de 13 ans.'
                    : 'La creación de cuentas de conductor está reservada a mayores de edad con permiso válido. Bamada no recopila intencionadamente datos de menores de 13 años.'}
                </p>
              </section>
            </div>
          )}

          {tab === 'terms' && (
            <div className="space-y-4 text-sm leading-relaxed text-neutral-200">
              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '1. Objet du service' : '1. Objeto del servicio'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'Bamada est une plateforme numérique de mise en relation entre passagers et chauffeurs indépendants (taxis, moto-taxis Jakarta et véhicules confort) à Bamako, Mali.'
                    : 'Bamada es una plataforma digital que conecta pasajeros con conductores independientes (taxis, mototaxis Jakarta y vehículos confort) en Bamako, Malí.'}
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '2. Comptes et vérification' : '2. Cuentas y verificación'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'Chaque utilisateur s’engage à fournir des informations exactes (nom, téléphone +223, e-mail). Les chauffeurs doivent soumettre des documents authentiques et à jour ; un compte chauffeur ne peut recevoir de courses qu’après approbation.'
                    : 'Cada usuario se compromete a proporcionar datos reales y actualizados (nombre, teléfono +223, correo). Los conductores deben enviar documentación auténtica y vigente; solo pueden recibir viajes tras ser aprobados.'}
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '3. Tarifs et paiements' : '3. Tarifas y pagos'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'Les estimations de course sont affichées en francs CFA (XOF) avant confirmation. Le paiement s’effectue en espèces ou via les moyens mobiles pris en charge (Orange Money, Moov Money, Wave) lorsqu’ils sont activés.'
                    : 'Las estimaciones de viaje se muestran en francos CFA (XOF) antes de confirmar. El pago se realiza en efectivo o mediante los métodos móviles compatibles (Orange Money, Moov Money, Wave) cuando estén activos.'}
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '4. Sécurité, respect et annulations' : '4. Seguridad, respeto y cancelaciones'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'Tout comportement abusif, frauduleux ou dangereux peut entraîner la suspension immédiate du compte. Le bouton SOS facilite l’alerte de vos proches mais ne remplace pas les services officiels d’urgence.'
                    : 'Cualquier conducta abusiva, fraudulenta o peligrosa puede provocar la suspensión inmediata de la cuenta. El botón SOS ayuda a avisar a tus contactos, pero no sustituye a los servicios oficiales de emergencia.'}
                </p>
              </section>

              <section className="space-y-1.5">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? '5. Évolution des conditions' : '5. Cambios en los términos'}
                </h2>
                <p className="text-xs text-neutral-300">
                  {isFr
                    ? 'Ces conditions peuvent être mises à jour avant et après le lancement officiel. La date de dernière mise à jour figure en haut de cette page.'
                    : 'Estos términos pueden actualizarse antes y después del lanzamiento oficial. La fecha de la última revisión figura en la parte superior de esta página.'}
                </p>
              </section>
            </div>
          )}

          {tab === 'deletion' && (
            <div className="space-y-4 text-sm leading-relaxed text-neutral-200">
              <div className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/12 p-3.5">
                <Trash2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                <p className="text-xs font-medium text-amber-100">
                  {isFr
                    ? 'Vous pouvez demander la suppression complète de votre compte Bamada et de vos données personnelles à tout moment.'
                    : 'Puedes solicitar la eliminación completa de tu cuenta Bamada y de tus datos personales en cualquier momento.'}
                </p>
              </div>

              <section className="space-y-2 text-xs text-neutral-300">
                <h2 className="text-base font-extrabold text-white">
                  {isFr ? 'Comment demander la suppression ?' : '¿Cómo solicitar la eliminación?'}
                </h2>
                <ol className="list-decimal space-y-1.5 pl-5">
                  <li>
                    {isFr
                      ? 'Envoyez un e-mail depuis l’adresse associée à votre compte (ou indiquez votre numéro +223).'
                      : 'Envía un correo desde la dirección asociada a tu cuenta (o indica tu número +223).'}
                  </li>
                  <li>
                    {isFr
                      ? 'Objet recommandé : « Suppression de compte Bamada ».'
                      : 'Asunto recomendado: «Eliminación de cuenta Bamada».'}
                  </li>
                  <li>
                    {isFr
                      ? 'Après vérification d’identité, votre profil, vos coordonnées privées et vos documents chauffeur sont supprimés sous 30 jours maximum (hors obligations légales de conservation).'
                      : 'Tras verificar tu identidad, tu perfil, datos privados y documentos de conductor se eliminan en un plazo máximo de 30 días (salvo obligación legal de conservación).'}
                  </li>
                </ol>
              </section>

              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
                  isFr ? 'Suppression de compte Bamada' : 'Eliminación de cuenta Bamada'
                )}`}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#18B84A] text-sm font-extrabold text-white shadow-lg shadow-[#18B84A]/25 active:scale-[0.98]"
              >
                <Mail className="h-4 w-4" />
                <span>
                  {isFr ? 'Écrire au support confidentialité' : 'Escribir al soporte de privacidad'}
                </span>
              </a>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
