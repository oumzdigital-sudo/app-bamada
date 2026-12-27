import type {
  AppMode,
  CanaryIsland,
  CountryCode,
  CurrencyCode,
  LatLngPoint,
  Neighborhood,
  PaymentMethod,
  PaymentOption,
  UserMode,
  VehicleOption,
  VehicleType,
} from './types';

export const APP_MODE_STORAGE_KEY = 'app_mode';
export const USER_ROLE_STORAGE_KEY = 'user_role';
export const CANARY_ISLAND_STORAGE_KEY = 'bamakoride_canary_island';

export const CANARY_ISLANDS: CanaryIsland[] = [
  'Gran Canaria',
  'Tenerife',
  'Lanzarote',
  'Fuerteventura',
  'La Palma',
  'La Gomera',
  'El Hierro',
];

export const BAMAKO_NEIGHBORHOODS: Neighborhood[] = [
  { id: 'bko-aci-2000', label: 'ACI 2000', subtitle: 'Quartier des affaires', city: 'bamako', lat: 12.6347, lng: -8.0273, icon: 'building' },
  { id: 'bko-hamdallaye', label: 'Hamdallaye', subtitle: 'Centre-ouest', city: 'bamako', lat: 12.6409, lng: -8.0205, icon: 'store' },
  { id: 'bko-badalabougou', label: 'Badalabougou', subtitle: 'Rive droite', city: 'bamako', lat: 12.6203, lng: -7.9912, icon: 'landmark' },
  { id: 'bko-magnambougou', label: 'Magnambougou', subtitle: 'Rive droite est', city: 'bamako', lat: 12.6164, lng: -7.9479, icon: 'home' },
  { id: 'bko-kalaban-coura', label: 'Kalaban Coura', subtitle: 'Zone sud', city: 'bamako', lat: 12.5819, lng: -7.9917, icon: 'home' },
  { id: 'bko-sogoniko', label: 'Sogoniko', subtitle: 'Gare routière', city: 'bamako', lat: 12.5961, lng: -7.9587, icon: 'navigation' },
  { id: 'bko-faladie', label: 'Faladié', subtitle: 'Tour d’Afrique', city: 'bamako', lat: 12.6038, lng: -7.9438, icon: 'compass' },
  { id: 'bko-hippodrome', label: 'Hippodrome', subtitle: 'Commune II', city: 'bamako', lat: 12.6606, lng: -7.9817, icon: 'trees' },
  { id: 'bko-niamakoro', label: 'Niamakoro', subtitle: 'Route aéroport', city: 'bamako', lat: 12.5798, lng: -7.9631, icon: 'plane' },
  { id: 'bko-yirimadio', label: 'Yirimadio', subtitle: 'Stade 26 Mars', city: 'bamako', lat: 12.5956, lng: -7.9168, icon: 'landmark' },
  { id: 'bko-lafiabougou', label: 'Lafiabougou', subtitle: 'Commune IV', city: 'bamako', lat: 12.6344, lng: -8.0462, icon: 'shopping' },
  { id: 'bko-djicoroni-para', label: 'Djicoroni Para', subtitle: 'Bord du fleuve', city: 'bamako', lat: 12.6177, lng: -8.0378, icon: 'waves' },
  { id: 'bko-missira', label: 'Missira', subtitle: 'Marché central', city: 'bamako', lat: 12.6518, lng: -7.9936, icon: 'shopping' },
];

export const LAS_PALMAS_NEIGHBORHOODS: Neighborhood[] = [
  { id: 'lpa-triana', label: 'Triana', subtitle: 'Zona comercial', city: 'las_palmas', lat: 28.1059, lng: -15.4167, icon: 'store' },
  { id: 'lpa-vegueta', label: 'Vegueta', subtitle: 'Casco histórico', city: 'las_palmas', lat: 28.1003, lng: -15.4148, icon: 'landmark' },
  { id: 'lpa-mesa-y-lopez', label: 'Mesa y López', subtitle: 'Avenida comercial', city: 'las_palmas', lat: 28.1338, lng: -15.4366, icon: 'shopping' },
  { id: 'lpa-las-canteras', label: 'Las Canteras', subtitle: 'Playa y paseo', city: 'las_palmas', lat: 28.1388, lng: -15.4357, icon: 'waves' },
  { id: 'lpa-guanarteme', label: 'Guanarteme', subtitle: 'Plaza del Pilar', city: 'las_palmas', lat: 28.1332, lng: -15.4449, icon: 'sun' },
  { id: 'lpa-alcaravaneras', label: 'Alcaravaneras', subtitle: 'Playa y centro', city: 'las_palmas', lat: 28.1264, lng: -15.4292, icon: 'waves' },
  { id: 'lpa-tamaraceite', label: 'Tamaraceite', subtitle: 'Zona oeste', city: 'las_palmas', lat: 28.1014, lng: -15.4754, icon: 'home' },
  { id: 'lpa-la-isleta', label: 'La Isleta', subtitle: 'Puerto y península', city: 'las_palmas', lat: 28.1492, lng: -15.4233, icon: 'navigation' },
  { id: 'lpa-san-cristobal', label: 'San Cristóbal', subtitle: 'Barrio marinero', city: 'las_palmas', lat: 28.0819, lng: -15.4152, icon: 'waves' },
  { id: 'lpa-ciudad-jardin', label: 'Ciudad Jardín', subtitle: 'Parque Doramas', city: 'las_palmas', lat: 28.1173, lng: -15.4272, icon: 'trees' },
  { id: 'lpa-siete-palmas', label: 'Siete Palmas', subtitle: 'Estadio y zona alta', city: 'las_palmas', lat: 28.1011, lng: -15.4517, icon: 'building' },
  { id: 'lpa-lomo-los-frailes', label: 'Lomo Los Frailes', subtitle: 'Zona residencial', city: 'las_palmas', lat: 28.0972, lng: -15.4685, icon: 'home' },
  { id: 'lpa-aeropuerto-gc', label: 'Aeropuerto Gran Canaria (LPA)', subtitle: 'Gando · Telde / Ingenio', city: 'las_palmas', lat: 27.9319, lng: -15.3866, icon: 'plane' },
  { id: 'lpa-maspalomas', label: 'Maspalomas / Playa del Inglés', subtitle: 'Sur · San Bartolomé de Tirajana', city: 'las_palmas', lat: 27.7606, lng: -15.586, icon: 'sun' },
];

export interface CanaryIslandMeta {
  id: CanaryIsland;
  label: string;
  mapCenter: { lat: number; lng: number; zoom: number };
  viewbox: string;
  fallbackPickup: LatLngPoint;
  defaultMunicipality: string;
  municipalities: string[];
  neighborhoods: Neighborhood[];
}

export const CANARY_ISLAND_CONFIGS: Record<CanaryIsland, CanaryIslandMeta> = {
  'Gran Canaria': {
    id: 'Gran Canaria',
    label: 'Gran Canaria',
    mapCenter: { lat: 28.1235, lng: -15.4363, zoom: 14 },
    viewbox: '-15.85,28.19,-15.35,27.73',
    fallbackPickup: {
      lat: 28.1095,
      lng: -15.4167,
      label: 'Parque San Telmo, Las Palmas',
      city: 'las_palmas',
    },
    defaultMunicipality: 'Las Palmas de Gran Canaria',
    municipalities: [
      'Las Palmas de Gran Canaria',
      'Telde',
      'San Bartolomé de Tirajana',
      'Arucas',
      'Mogán',
      'Agüimes',
      'Ingenio',
      'Gáldar',
    ],
    neighborhoods: LAS_PALMAS_NEIGHBORHOODS,
  },
  Tenerife: {
    id: 'Tenerife',
    label: 'Tenerife',
    mapCenter: { lat: 28.4636, lng: -16.2518, zoom: 13 },
    viewbox: '-16.93,28.60,-16.11,27.99',
    fallbackPickup: {
      lat: 28.467,
      lng: -16.2471,
      label: 'Plaza de España, Santa Cruz',
      city: 'las_palmas',
    },
    defaultMunicipality: 'Santa Cruz de Tenerife',
    municipalities: [
      'Santa Cruz de Tenerife',
      'San Cristóbal de La Laguna',
      'Adeje',
      'Arona',
      'Puerto de la Cruz',
      'Granadilla de Abona',
      'La Orotava',
    ],
    neighborhoods: [
      { id: 'tf-plaza-espana', label: 'Plaza de España', subtitle: 'Santa Cruz · Centro', city: 'las_palmas', lat: 28.467, lng: -16.2471, icon: 'landmark' },
      { id: 'tf-la-laguna', label: 'La Laguna Centro', subtitle: 'Casco histórico', city: 'las_palmas', lat: 28.4874, lng: -16.3159, icon: 'building' },
      { id: 'tf-teresitas', label: 'Playa de Las Teresitas', subtitle: 'San Andrés', city: 'las_palmas', lat: 28.5085, lng: -16.1856, icon: 'waves' },
      { id: 'tf-puerto-cruz', label: 'Puerto de la Cruz', subtitle: 'Lago Martiánez', city: 'las_palmas', lat: 28.4167, lng: -16.5488, icon: 'sun' },
      { id: 'tf-costa-adeje', label: 'Costa Adeje', subtitle: 'Zona turística sur', city: 'las_palmas', lat: 28.0897, lng: -16.7347, icon: 'sun' },
      { id: 'tf-los-cristianos', label: 'Los Cristianos', subtitle: 'Puerto · Arona', city: 'las_palmas', lat: 28.0517, lng: -16.7161, icon: 'waves' },
      { id: 'tf-tfs', label: 'Aeropuerto Tenerife Sur (TFS)', subtitle: 'Granadilla de Abona', city: 'las_palmas', lat: 28.0445, lng: -16.5725, icon: 'plane' },
      { id: 'tf-tfn', label: 'Aeropuerto Tenerife Norte (TFN)', subtitle: 'Los Rodeos · La Laguna', city: 'las_palmas', lat: 28.4827, lng: -16.3415, icon: 'plane' },
    ],
  },
  Lanzarote: {
    id: 'Lanzarote',
    label: 'Lanzarote',
    mapCenter: { lat: 28.963, lng: -13.5477, zoom: 12 },
    viewbox: '-13.89,29.24,-13.40,28.83',
    fallbackPickup: {
      lat: 28.963,
      lng: -13.5477,
      label: 'Charco de San Ginés, Arrecife',
      city: 'las_palmas',
    },
    defaultMunicipality: 'Arrecife',
    municipalities: ['Arrecife', 'Tías', 'Yaiza', 'Teguise', 'San Bartolomé', 'Haría'],
    neighborhoods: [
      { id: 'lz-arrecife', label: 'Arrecife Centro', subtitle: 'Charco de San Ginés', city: 'las_palmas', lat: 28.963, lng: -13.5477, icon: 'landmark' },
      { id: 'lz-aeropuerto', label: 'Aeropuerto de Lanzarote (ACE)', subtitle: 'Guacimeta · San Bartolomé', city: 'las_palmas', lat: 28.9455, lng: -13.6052, icon: 'plane' },
      { id: 'lz-puerto-carmen', label: 'Puerto del Carmen', subtitle: 'Avenida de las Playas · Tías', city: 'las_palmas', lat: 28.9225, lng: -13.665, icon: 'waves' },
      { id: 'lz-costa-teguise', label: 'Costa Teguise', subtitle: 'Playa Las Cucharas', city: 'las_palmas', lat: 28.9986, lng: -13.4926, icon: 'sun' },
      { id: 'lz-playa-blanca', label: 'Playa Blanca', subtitle: 'Puerto · Yaiza', city: 'las_palmas', lat: 28.8617, lng: -13.8308, icon: 'waves' },
    ],
  },
  Fuerteventura: {
    id: 'Fuerteventura',
    label: 'Fuerteventura',
    mapCenter: { lat: 28.5004, lng: -13.8627, zoom: 12 },
    viewbox: '-14.52,28.76,-13.80,28.04',
    fallbackPickup: {
      lat: 28.5004,
      lng: -13.8627,
      label: 'Puerto del Rosario Centro',
      city: 'las_palmas',
    },
    defaultMunicipality: 'Puerto del Rosario',
    municipalities: ['Puerto del Rosario', 'La Oliva', 'Pájara', 'Antigua', 'Tuineje'],
    neighborhoods: [
      { id: 'fv-puerto-rosario', label: 'Puerto del Rosario', subtitle: 'Capital · Muelle', city: 'las_palmas', lat: 28.5004, lng: -13.8627, icon: 'building' },
      { id: 'fv-aeropuerto', label: 'Aeropuerto Fuerteventura (FUE)', subtitle: 'El Matorral', city: 'las_palmas', lat: 28.4527, lng: -13.8638, icon: 'plane' },
      { id: 'fv-corralejo', label: 'Corralejo', subtitle: 'Puerto y Dunas · La Oliva', city: 'las_palmas', lat: 28.731, lng: -13.8688, icon: 'waves' },
      { id: 'fv-caleta-fuste', label: 'Caleta de Fuste', subtitle: 'Castillo · Antigua', city: 'las_palmas', lat: 28.3958, lng: -13.8606, icon: 'sun' },
      { id: 'fv-morro-jable', label: 'Morro Jable', subtitle: 'Jandía · Pájara', city: 'las_palmas', lat: 28.0512, lng: -14.3516, icon: 'waves' },
    ],
  },
  'La Palma': {
    id: 'La Palma',
    label: 'La Palma',
    mapCenter: { lat: 28.6835, lng: -17.7642, zoom: 12 },
    viewbox: '-18.02,28.86,-17.72,28.45',
    fallbackPickup: {
      lat: 28.6835,
      lng: -17.7642,
      label: 'Santa Cruz de La Palma',
      city: 'las_palmas',
    },
    defaultMunicipality: 'Santa Cruz de La Palma',
    municipalities: ['Santa Cruz de La Palma', 'Los Llanos de Aridane', 'El Paso', 'Breña Baja', 'Tazacorte'],
    neighborhoods: [
      { id: 'lp-sc', label: 'Santa Cruz de La Palma', subtitle: 'Calle Real · Puerto', city: 'las_palmas', lat: 28.6835, lng: -17.7642, icon: 'landmark' },
      { id: 'lp-aeropuerto', label: 'Aeropuerto de La Palma (SPC)', subtitle: 'Villa de Mazo', city: 'las_palmas', lat: 28.6265, lng: -17.7556, icon: 'plane' },
      { id: 'lp-los-llanos', label: 'Los Llanos de Aridane', subtitle: 'Valle de Aridane', city: 'las_palmas', lat: 28.6585, lng: -17.9144, icon: 'store' },
      { id: 'lp-tazacorte', label: 'Puerto de Tazacorte', subtitle: 'Costa oeste', city: 'las_palmas', lat: 28.6512, lng: -17.9467, icon: 'waves' },
    ],
  },
  'La Gomera': {
    id: 'La Gomera',
    label: 'La Gomera',
    mapCenter: { lat: 28.0916, lng: -17.1133, zoom: 12 },
    viewbox: '-17.36,28.22,-17.09,28.01',
    fallbackPickup: {
      lat: 28.0916,
      lng: -17.1133,
      label: 'San Sebastián de La Gomera',
      city: 'las_palmas',
    },
    defaultMunicipality: 'San Sebastián de La Gomera',
    municipalities: ['San Sebastián de La Gomera', 'Valle Gran Rey', 'Alajeró', 'Vallehermoso', 'Hermigua'],
    neighborhoods: [
      { id: 'lg-san-sebastian', label: 'San Sebastián de La Gomera', subtitle: 'Puerto · Torre del Conde', city: 'las_palmas', lat: 28.0916, lng: -17.1133, icon: 'navigation' },
      { id: 'lg-valle-gran-rey', label: 'Valle Gran Rey', subtitle: 'La Playa · Vueltas', city: 'las_palmas', lat: 28.0886, lng: -17.3347, icon: 'waves' },
      { id: 'lg-playa-santiago', label: 'Playa de Santiago', subtitle: 'Aeropuerto · Alajeró', city: 'las_palmas', lat: 28.0294, lng: -17.1977, icon: 'plane' },
    ],
  },
  'El Hierro': {
    id: 'El Hierro',
    label: 'El Hierro',
    mapCenter: { lat: 27.8063, lng: -17.9158, zoom: 12 },
    viewbox: '-18.17,27.86,-17.88,27.63',
    fallbackPickup: {
      lat: 27.8063,
      lng: -17.9158,
      label: 'Valverde Centro, El Hierro',
      city: 'las_palmas',
    },
    defaultMunicipality: 'Valverde',
    municipalities: ['Valverde', 'La Frontera', 'El Pinar'],
    neighborhoods: [
      { id: 'eh-valverde', label: 'Valverde', subtitle: 'Capital insular', city: 'las_palmas', lat: 27.8063, lng: -17.9158, icon: 'building' },
      { id: 'eh-aeropuerto', label: 'Aeropuerto de El Hierro (VDE)', subtitle: 'Los Cangrejos · Valverde', city: 'las_palmas', lat: 27.8148, lng: -17.8871, icon: 'plane' },
      { id: 'eh-la-estaca', label: 'Puerto de La Estaca', subtitle: 'Terminal marítima', city: 'las_palmas', lat: 27.7852, lng: -17.9012, icon: 'navigation' },
      { id: 'eh-frontera', label: 'Tigaday / La Frontera', subtitle: 'Valle de El Golfo', city: 'las_palmas', lat: 27.7544, lng: -18.0094, icon: 'trees' },
      { id: 'eh-restinga', label: 'La Restinga', subtitle: 'Sur · El Pinar', city: 'las_palmas', lat: 27.6413, lng: -17.9813, icon: 'waves' },
    ],
  },
};

export interface ModeTranslations {
  // Auth & Role Gate
  heroTitle: string;
  heroSubtitle: string;
  chooseRolePrompt: string;
  rolePassengerGiant: string;
  roleDriverGiant: string;
  rolePassengerSub: string;
  roleDriverSub: string;
  rolePassenger: string;
  roleDriver: string;
  quickTestTitle: string;
  quickTestSubtitle: string;
  quickTestPassenger: string;
  quickTestDriver: string;
  authCancelled: string;
  authError: string;
  authPopupBlocked: string;
  authInAppBrowser: string;
  authRedirectBtn: string;
  authDomainError: string;
  authNetworkError: string;
  authConnectedAsPrefix: string;
  authSwitchAccountBtn: string;
  authCopyLinkBtn: string;
  authLinkCopiedMsg: string;
  preparingAccount: string;
  syncNote: string;
  roleConflictTitle: string;
  roleConflictContinueBtn: string;
  roleConflictResetBtn: string;
  // Passenger & Driver Registration
  passengerRegTitle: string;
  passengerRegSubtitle: string;
  driverRegTitle: string;
  stepOfPrefix: string;
  stepWord: string;
  firstNameLabel: string;
  lastNameLabel: string;
  phoneLabel: string;
  passwordLabel: string;
  profilePhotoOptLabel: string;
  facePhotoReqLabel: string;
  uploadPhotoBtn: string;
  changePhotoBtn: string;
  preferredPaymentLabel: string;
  nextStepBtn: string;
  prevStepBtn: string;
  finishRegBtn: string;
  vehicleTypeLabel: string;
  brandLabel: string;
  modelLabel: string;
  colorLabel: string;
  yearLabel: string;
  plateLabel: string;
  vehiclePhotoLabel: string;
  companyLabel: string;
  companyPlaceholder: string;
  licenseNumberLabel: string;
  dniFrontLabel: string;
  dniBackLabel: string;
  licensePhotoLabel: string;
  waitingVerifyTitle: string;
  waitingVerifyDesc: string;
  autoApproveTestBtn: string;
  missingRequiredError: string;
  // Passenger home & map
  settingsTitle: string;
  mapPickInstruction: string;
  gpsLocationLabel: string;
  recenterLabel: string;
  cancel: string;
  whereToQuestion: string;
  clearDestination: string;
  fromPrefix: string;
  availableShort: string;
  orderButton: string;
  orderError: string;
  chooseDestAndVehicleError: string;
  searchingTitle: string;
  searchingHint: string;
  callDriverWaiting: string;
  driverOnWay: string;
  driverArrived: string;
  rideInProgress: string;
  toPrefix: string;
  pickupPrefix: string;
  hereShort: string;
  details: string;
  viewDriverProfileHint: string;
  viewOnMap: string;
  call: string;
  noPhoneHint: string;
  message: string;
  share: string;
  linkCopied: string;
  sosTitle: string;
  sosDescription: string;
  sendSos: string;
  callPolice: string;
  emergencyNumber: string;
  sosSent: string;
  sosFallback: string;
  close: string;
  pointOnMap: string;
  // Chat notification
  newMessageFrom: string;
  // Driver Details modal
  driverDetailsTitle: string;
  verifiedDocBadge: string;
  pendingDocBadge: string;
  experienceYearsSuffix: string;
  completedTripsSuffix: string;
  reviewsTitle: string;
  sampleReviews: { author: string; text: string; rating: number }[];
  // Share & Public tracking
  shareModalTitle: string;
  shareModalDesc: string;
  shareWhatsappBtn: string;
  copyLinkBtn: string;
  previewTrackBtn: string;
  trackStatusOnWay: string;
  trackStatusInRide: string;
  trackStatusFinished: string;
  trackEndedBanner: string;
  trackLoading: string;
  trackNotFound: string;
  trackLiveMapLabel: string;
  // DestinationSheet
  whereGoingTitle: string;
  pickupPointTitle: string;
  searchNeighborhoodPlaceholder: string;
  voiceUnavailable: string;
  voiceListening: string;
  voiceNotHeard: string;
  voiceStartError: string;
  myGpsTitle: string;
  myGpsSubtitle: string;
  pickOnMapTitle: string;
  pickOnMapSubtitle: string;
  noNeighborhoodFound: string;
  // DriverView
  onlineLabel: string;
  offlineLabel: string;
  onlineReadyPrefix: string;
  driverOnlineWaiting: string;
  offlineHint: string;
  verifyRequiredWarning: string;
  soundOk: string;
  testSound: string;
  plateSavedPrefix: string;
  statusChangeError: string;
  rideAlreadyTaken: string;
  rideAcceptedNotice: string;
  goToPassenger: string;
  waitForPassenger: string;
  driveToDestination: string;
  passengerLabel: string;
  thenToPrefix: string;
  btnArriving: string;
  btnStartRide: string;
  btnFinishRide: string;
  todayLabel: string;
  rideSingular: string;
  ridePlural: string;
  newRideAlert: string;
  fromWord: string;
  toWord: string;
  acceptButton: string;
  refuseButton: string;
  youEarned: string;
  paymentPrefix: string;
  cashCollected: string;
  backOnline: string;
  myEarningsTitle: string;
  noCompletedRides: string;
  payNowInRideBtn: string;
  paidStatusBadge: string;
  pendingPaymentBadge: string;
  driverWaitingPaymentTitle: string;
  driverWaitingPaymentHint: string;
  driverCollectCashTitle: string;
  driverCollectCashHint: string;
  driverPaymentReceivedTitle: string;
  backOnlinePendingBtn: string;
  earnedTodayPaidLabel: string;
  pendingCollectionLabel: string;
  howDriverReceivesTitle: string;
  howDriverReceivesCash: string;
  howDriverReceivesDigital: string;
  backToActiveRideBtn: string;
  // PaymentFlowModal
  paymentSuccessTitle: string;
  thanksRiding: string;
  receiptLabel: string;
  paymentLabel: string;
  vehicleLabel: string;
  driverLabel: string;
  tripLabel: string;
  newRideButton: string;
  confirmOnPhoneTitle: string;
  waitingValidation: string;
  confirmPaidButton: string;
  changeNumberButton: string;
  rideFinishedLabel: string;
  payRideTitle: string;
  cashInstructionPrefix: string;
  cashInstructionSuffix: string;
  numberLabelPrefix: string;
  waveScanHint: string;
  testCardNotice: string;
  cardNumberLabel: string;
  cardExpiryLabel: string;
  cardCvcLabel: string;
  paypalTestNotice: string;
  paypalAccountLabel: string;
  paypalActionButton: string;
  cashHandedButton: string;
  sendRequestButton: string;
  waveScannedButton: string;
  payNowButton: string;
  invalidPhoneError: string;
  invalidCardError: string;
  confirmPaymentError: string;
  // Mutual start/finish confirmations & post-ride options
  waitingPassengerStartTitle: string;
  waitingPassengerStartHint: string;
  passengerConfirmStartTitle: string;
  passengerConfirmStartDesc: string;
  passengerConfirmStartBtn: string;
  waitingPassengerFinishTitle: string;
  waitingPassengerFinishHint: string;
  passengerConfirmFinishTitle: string;
  passengerConfirmFinishDesc: string;
  passengerConfirmFinishBtn: string;
  notYetChatBtn: string;
  downloadReceiptBtn: string;
  receiptDownloadedBtn: string;
  receiptPaidTag: string;
  receiptCompletedTag: string;
  receiptTotalLabel: string;
  receiptDistanceLabel: string;
  rateDriverTitle: string;
  rateDriverPlaceholder: string;
  submitReviewBtn: string;
  reviewSubmittedTitle: string;
  yourRatingLabel: string;
  viewHistoryBtn: string;
  viewReceiptBtn: string;
  lastRideOptionsLabel: string;
  // RideChatModal
  liveMessagesSubtitle: string;
  chatEmptyHint: string;
  chatPlaceholder: string;
  passengerQuickReplies: string[];
  driverQuickReplies: string[];
  // ProfileView
  backBtn: string;
  modeSwitcherTitle: string;
  modeButtonEspana: string;
  modeButtonBamako: string;
  adminDashboardTitle: string;
  adminTodayRides: string;
  adminOnlineDrivers: string;
  adminTotalRevenue: string;
  adminSosAlertSuffix: string;
  adminPendingDriversTitle: string;
  adminApproveBtn: string;
  displayNameLabel: string;
  paymentPhoneLabel: string;
  myDriverVehicleLabel: string;
  saveChangesButton: string;
  savedLabel: string;
  rideHistoryTitle: string;
  noHistoryHint: string;
  signOutButton: string;
  switchRoleSignOutBtn: string;
  fixedRoleBanner: string;
  // PWA
  installApp: string;
  installIos: string;
  iosGuideTitle: string;
  iosSteps: string[];
  gotIt: string;
  offlineBanner: string;
  backendErrorBanner: string;
  retryBtn: string;
  // Canary Islands & Taximeter
  islandLabel: string;
  municipalityLabel: string;
  ibanLabel: string;
  ibanPlaceholder: string;
  availabilityLibre: string;
  availabilityOcupado: string;
  taximeterLabel: string;
  taximeterHint: string;
  estimatedLabel: string;
  commissionLabel: string;
  nearby3kmLabel: string;
  // 10-screen mobile UI redesign keys
  welcomeHeroTitle: string;
  welcomeHeroSub: string;
  welcomeStartBtn: string;
  signInWithGoogleBtn: string;
  tabHome: string;
  tabWork: string;
  tabFavorites: string;
  chooseVehicleTitle: string;
  vehiclePassengersOne: string;
  vehiclePassengersGroup: string;
  confirmOrderBtn: string;
  driverFoundTitle: string;
  tripsCountSuffix: string;
  etaLabel: string;
  distanceLabel: string;
  rideAmountLabel: string;
  paymentTitle: string;
  choosePaymentMethodTitle: string;
  rateYourTripTitle: string;
  rateYourTripPlaceholder: string;
  sendBtn: string;
  myProfileTitle: string;
  menuMyTrips: string;
  menuPaymentMethods: string;
  menuSavedAddresses: string;
  menuRegionMode: string;
  menuAccountSettings: string;
  menuAdminPanel: string;
  navHome: string;
  navTrips: string;
  navMessages: string;
  navProfile: string;
  savedPlaceTapHint: string;
  savedPlaceClearBtn: string;
  noSavedAddressesHint: string;
  noActiveMessagesHint: string;
}

export interface AppModeConfig {
  mode: AppMode;
  language: 'es' | 'fr';
  speechLang: string;
  bannerText: string;
  cityLabel: string;
  mapCenter: { lat: number; lng: number; zoom: number };
  fallbackPickup: LatLngPoint;
  defaultCountryCode: CountryCode;
  phonePlaceholder: string;
  paymentPhonePlaceholder: string;
  defaultPlatePlaceholder: string;
  defaultLicensePlaceholder: string;
  defaultVehicleBrand: string;
  defaultVehicleModel: string;
  defaultVehicleColor: string;
  currency: CurrencyCode;
  currencySymbol: string;
  neighborhoods: Neighborhood[];
  vehicles: VehicleOption[];
  payments: PaymentOption[];
  t: ModeTranslations;
}

const MOTO_IMG = '/src/assets/images/vehicle_moto_1797038538369.jpg';
const TAXI_IMG = '/src/assets/images/vehicle_taxi_1797038539454.jpg';
const CONFORT_IMG = '/src/assets/images/vehicle_confort_1797038539399.jpg';

const ESPANA_PAYMENTS: PaymentOption[] = [
  { id: 'especes', label: 'Efectivo', shortLabel: 'Efectivo', accentBg: 'bg-neutral-900', accentText: 'text-white' },
  { id: 'bizum', label: 'Bizum', shortLabel: 'Bizum', tag: 'ES', accentBg: 'bg-[#05C3DD]', accentText: 'text-neutral-950', requiresPhone: true },
  { id: 'carte', label: 'Tarjeta', shortLabel: 'Tarjeta', accentBg: 'bg-[#1F2937]', accentText: 'text-[#FCD116]' },
  { id: 'paypal', label: 'PayPal (simulado)', shortLabel: 'PayPal', accentBg: 'bg-[#003087]', accentText: 'text-white' },
];

const BAMAKO_PAYMENTS: PaymentOption[] = [
  { id: 'especes', label: 'Espèces', shortLabel: 'Espèces', accentBg: 'bg-neutral-900', accentText: 'text-white' },
  { id: 'orange_money', label: 'Orange Money', shortLabel: 'Orange', accentBg: 'bg-[#FF6600]', accentText: 'text-white', requiresPhone: true },
  { id: 'moov_money', label: 'Moov Money', shortLabel: 'Moov', accentBg: 'bg-[#0066B3]', accentText: 'text-white', requiresPhone: true },
  { id: 'wave', label: 'Wave', shortLabel: 'Wave', accentBg: 'bg-[#1DC4FF]', accentText: 'text-neutral-950' },
];

export const MODE_CONFIGS: Record<AppMode, AppModeConfig> = {
  espana: {
    mode: 'espana',
    language: 'es',
    speechLang: 'es-ES',
    bannerText: 'MODO PRUEBA - LAS PALMAS',
    cityLabel: 'Las Palmas',
    mapCenter: { lat: 28.1235, lng: -15.4363, zoom: 14 },
    fallbackPickup: {
      lat: 28.1095,
      lng: -15.4167,
      label: 'Parque San Telmo, Las Palmas',
      city: 'las_palmas',
    },
    defaultCountryCode: '+34',
    phonePlaceholder: '600 00 00 00',
    paymentPhonePlaceholder: '+34 600 00 00 00',
    defaultPlatePlaceholder: 'TEST-123',
    defaultLicensePlaceholder: 'ES-99887766',
    defaultVehicleBrand: 'Yamaha',
    defaultVehicleModel: 'Yamaha NMAX',
    defaultVehicleColor: 'Negro',
    currency: 'EUR',
    currencySymbol: '€',
    neighborhoods: LAS_PALMAS_NEIGHBORHOODS,
    vehicles: [
      { id: 'moto', label: 'Moto', basePrice: 2.5, baseShort: '2,50 €', perKmPrice: 0.8, avgSpeedKmh: 28, defaultModel: 'Yamaha NMAX', image: MOTO_IMG },
      { id: 'taxi', label: 'Taxi', basePrice: 4.0, baseShort: '4,00 €', perKmPrice: 0.8, avgSpeedKmh: 22, defaultModel: 'Toyota Corolla', image: TAXI_IMG },
      { id: 'confort', label: 'Confort', basePrice: 6.0, baseShort: '6,00 €', perKmPrice: 0.8, avgSpeedKmh: 24, defaultModel: 'Berlina A/C', image: CONFORT_IMG },
    ],
    payments: ESPANA_PAYMENTS,
    t: {
      heroTitle: 'Elige tu cuenta para empezar',
      heroSubtitle: 'Pasajero y conductor están totalmente separados por seguridad.',
      chooseRolePrompt: 'Selecciona tu tipo de cuenta (con Google):',
      rolePassengerGiant: 'SOY PASAJERO',
      roleDriverGiant: 'SOY CONDUCTOR',
      rolePassengerSub: 'Pedir viajes en 2 toques',
      roleDriverSub: 'Recibir viajes verificados',
      rolePassenger: 'Pasajero',
      roleDriver: 'Conductor',
      quickTestTitle: 'Cuenta Test Rápida (Las Palmas)',
      quickTestSubtitle: 'Acceso directo para probar con 2 móviles sin subir documentos.',
      quickTestPassenger: 'Entrar como Pasajero Test',
      quickTestDriver: 'Entrar como Conductor Test',
      authCancelled: 'Inicio de sesión cancelado. Pulsa de nuevo para entrar.',
      authError: 'No se pudo iniciar sesión con Google. Inténtalo de nuevo.',
      authPopupBlocked: 'Tu móvil bloqueó la ventana de Google. Pulsa el botón de abajo para entrar directo.',
      authInAppBrowser: 'Estás dentro de WhatsApp/Instagram y Google bloquea el acceso aquí. Pulsa el menú (⋮ o Compartir) y elige "Abrir en Safari" o "Abrir en Chrome".',
      authRedirectBtn: 'Entrar directo con Google',
      authDomainError: 'Dominio no autorizado para entrar con Google',
      authNetworkError: 'Sin conexión con Google. Revisa tu Wi‑Fi o datos móviles.',
      authConnectedAsPrefix: 'Google conectado:',
      authSwitchAccountBtn: 'Cambiar cuenta',
      authCopyLinkBtn: 'Copiar enlace para Chrome / Safari',
      authLinkCopiedMsg: 'Enlace copiado. Ábrelo en Chrome o Safari.',
      preparingAccount: 'Preparando tu cuenta…',
      syncNote: 'Rol bloqueado por cuenta y sincronizado en tiempo real',
      roleConflictTitle: 'Esta cuenta ya está registrada con otro rol',
      roleConflictContinueBtn: 'Entrar en mi cuenta actual',
      roleConflictResetBtn: 'Reiniciar y registrarme con el nuevo rol',
      passengerRegTitle: 'Registro de Pasajero',
      passengerRegSubtitle: 'Solo tus datos básicos para pedir viaje al instante.',
      driverRegTitle: 'Registro de Conductor',
      stepOfPrefix: 'Paso',
      stepWord: 'de',
      firstNameLabel: 'Nombre',
      lastNameLabel: 'Apellidos',
      phoneLabel: 'Número de teléfono',
      passwordLabel: 'Contraseña',
      profilePhotoOptLabel: 'Foto de perfil (opcional)',
      facePhotoReqLabel: 'Foto de cara (obligatoria)',
      uploadPhotoBtn: 'Subir foto',
      changePhotoBtn: 'Cambiar foto',
      preferredPaymentLabel: 'Forma de pago preferida',
      nextStepBtn: 'Siguiente paso',
      prevStepBtn: 'Atrás',
      finishRegBtn: 'Finalizar registro',
      vehicleTypeLabel: 'Tipo de vehículo',
      brandLabel: 'Marca',
      modelLabel: 'Modelo',
      colorLabel: 'Color',
      yearLabel: 'Año',
      plateLabel: 'Matrícula / Placa (obligatoria)',
      vehiclePhotoLabel: 'Foto del vehículo',
      companyLabel: 'Empresa (o "Independiente")',
      companyPlaceholder: 'Independiente',
      licenseNumberLabel: 'Número de licencia / Permiso de conducir',
      dniFrontLabel: 'Foto de DNI / CNI (por delante)',
      dniBackLabel: 'Foto de DNI / CNI (por detrás)',
      licensePhotoLabel: 'Foto del Permiso de conducir',
      waitingVerifyTitle: 'En espera de verificación',
      waitingVerifyDesc: 'Tu documentación está siendo revisada. No puedes ponerte en línea hasta la aprobación del administrador.',
      autoApproveTestBtn: 'Aprobar automáticamente para probar',
      missingRequiredError: 'Completa los campos obligatorios para continuar.',
      settingsTitle: 'Ajustes',
      mapPickInstruction: 'Toca el mapa para marcar tu destino',
      gpsLocationLabel: 'Mi posición GPS',
      recenterLabel: 'Centrar en mi posición GPS',
      cancel: 'Cancelar',
      whereToQuestion: '¿Dónde vas?',
      clearDestination: 'Borrar destino',
      fromPrefix: 'Desde',
      availableShort: 'disp.',
      orderButton: 'Pedir viaje',
      orderError: 'No se pudo enviar el viaje. Inténtalo de nuevo.',
      chooseDestAndVehicleError: 'Elige destino y vehículo',
      searchingTitle: 'Buscando conductor…',
      searchingHint: 'En cuanto un conductor acepte, aparecerá aquí con alerta sonora.',
      callDriverWaiting: 'Llamar al conductor (esperando)',
      driverOnWay: 'Conductor en camino',
      driverArrived: 'Tu conductor ha llegado',
      rideInProgress: 'Viaje en curso',
      toPrefix: 'Hacia',
      pickupPrefix: 'Recogida:',
      hereShort: 'Aquí',
      details: 'Detalles',
      viewDriverProfileHint: 'Toca para ver perfil y verificación',
      viewOnMap: 'VER EN EL MAPA',
      call: 'Llamar',
      noPhoneHint: 'Teléfono no configurado. Usa Mensaje.',
      message: 'Mensaje',
      share: 'Compartir',
      linkCopied: 'Enlace de seguimiento copiado.',
      sosTitle: '¿Necesitas ayuda urgente?',
      sosDescription: 'Esta alerta registra tu viaje en curso con tu posición actual.',
      sendSos: 'Enviar alerta SOS',
      callPolice: 'Llamar a emergencias (112)',
      emergencyNumber: '112',
      sosSent: 'Alerta SOS registrada. Puedes llamar al 112.',
      sosFallback: 'Llama directamente al 112.',
      close: 'Cerrar',
      pointOnMap: 'Punto en el mapa',
      newMessageFrom: 'Nuevo mensaje de',
      driverDetailsTitle: 'Detalles del conductor',
      verifiedDocBadge: 'Documento verificado',
      pendingDocBadge: 'Verificación pendiente',
      experienceYearsSuffix: 'años de experiencia',
      completedTripsSuffix: 'viajes realizados',
      reviewsTitle: 'Comentarios de otros pasajeros',
      sampleReviews: [
        { author: 'María G.', text: 'Muy puntual, conducción suave y casco limpio.', rating: 5.0 },
        { author: 'Carlos R.', text: 'Conoce bien Las Palmas y llegó rápido a Triana.', rating: 4.9 },
        { author: 'Laura M.', text: 'Trato amable y ruta directa hasta Las Canteras.', rating: 4.8 },
      ],
      shareModalTitle: 'Compartir viaje en vivo',
      shareModalDesc: 'Cualquier familiar con este enlace verá tu ruta y la posición del conductor en tiempo real sin registrarse.',
      shareWhatsappBtn: 'Enviar por WhatsApp',
      copyLinkBtn: 'Copiar enlace',
      previewTrackBtn: 'Abrir vista en vivo',
      trackStatusOnWay: 'EN CAMINO',
      trackStatusInRide: 'EN VIAJE',
      trackStatusFinished: 'VIAJE TERMINADO',
      trackEndedBanner: 'Viaje finalizado - Ya no se comparte ubicación',
      trackLoading: 'Cargando seguimiento en vivo…',
      trackNotFound: 'Enlace de seguimiento no encontrado o expirado.',
      trackLiveMapLabel: 'Ubicación compartida en tiempo real',
      whereGoingTitle: '¿Dónde vas?',
      pickupPointTitle: 'Punto de recogida',
      searchNeighborhoodPlaceholder: 'Buscar un barrio...',
      voiceUnavailable: 'Micrófono no disponible en este navegador.',
      voiceListening: 'Escuchando… di el nombre del barrio.',
      voiceNotHeard: 'No te he oído. Elige un barrio abajo.',
      voiceStartError: 'No se pudo iniciar el micrófono.',
      myGpsTitle: 'Mi posición GPS',
      myGpsSubtitle: 'Ubicación actual en directo',
      pickOnMapTitle: 'Elegir en el mapa',
      pickOnMapSubtitle: 'Marca el punto con tu dedo',
      noNeighborhoodFound: 'No se encontró ningún barrio para',
      onlineLabel: 'EN LÍNEA',
      offlineLabel: 'DESCONECTADO',
      onlineReadyPrefix: 'Listo',
      driverOnlineWaiting: 'ESTÁS EN LÍNEA - Esperando viajes...',
      offlineHint: 'Toca para recibir viajes',
      verifyRequiredWarning: 'Cuenta pendiente de verificación para recibir viajes.',
      soundOk: 'Sonido OK',
      testSound: 'Probar sonido',
      plateSavedPrefix: 'Matrícula guardada:',
      statusChangeError: 'No se pudo cambiar el estado.',
      rideAlreadyTaken: 'Este viaje ya fue aceptado por otro conductor.',
      rideAcceptedNotice: 'Has aceptado el viaje',
      goToPassenger: 'Ve a recoger al pasajero',
      waitForPassenger: 'Espera al pasajero',
      driveToDestination: 'Conduce hacia el destino',
      passengerLabel: 'Pasajero:',
      thenToPrefix: 'Luego hacia:',
      btnArriving: 'HE LLEGADO',
      btnStartRide: 'INICIAR VIAJE',
      btnFinishRide: 'TERMINAR VIAJE',
      todayLabel: 'Hoy:',
      rideSingular: 'viaje',
      ridePlural: 'viajes',
      newRideAlert: '¡NUEVO VIAJE!',
      fromWord: 'Desde',
      toWord: 'Hasta',
      acceptButton: 'Aceptar',
      refuseButton: 'Rechazar',
      youEarned: 'Has ganado',
      paymentPrefix: 'Pago:',
      cashCollected: 'Efectivo cobrado',
      backOnline: 'Volver en línea',
      myEarningsTitle: 'Mis ingresos',
      noCompletedRides: 'Aún no hay viajes terminados. Ponte en línea para recibir solicitudes.',
      payNowInRideBtn: 'Pagar viaje ahora',
      paidStatusBadge: 'Pagado',
      pendingPaymentBadge: 'Pago pendiente',
      driverWaitingPaymentTitle: 'Esperando pago del pasajero…',
      driverWaitingPaymentHint: 'El pasajero está completando el pago en su móvil. Recibirás confirmación aquí al instante.',
      driverCollectCashTitle: 'Cobrar en efectivo al pasajero',
      driverCollectCashHint: 'Pide el importe en mano al pasajero y pulsa abajo para confirmar que lo has cobrado.',
      driverPaymentReceivedTitle: '¡Pago recibido!',
      backOnlinePendingBtn: 'Volver en línea (cobro pendiente)',
      earnedTodayPaidLabel: 'Cobrado hoy:',
      pendingCollectionLabel: 'Pendiente de cobro',
      howDriverReceivesTitle: 'Cómo recibes los pagos',
      howDriverReceivesCash: 'Efectivo: lo cobras en mano al pasajero y pulsas «Efectivo cobrado».',
      howDriverReceivesDigital: 'Tarjeta / Bizum / PayPal: el pasajero paga en su app (en camino o al llegar) y queda confirmado aquí al instante.',
      backToActiveRideBtn: 'Volver al viaje',
      paymentSuccessTitle: 'Pago completado',
      thanksRiding: 'Gracias por viajar con Bamada',
      receiptLabel: 'Recibo',
      paymentLabel: 'Pago',
      vehicleLabel: 'Vehículo',
      driverLabel: 'Conductor',
      tripLabel: 'Trayecto',
      newRideButton: 'Nuevo viaje',
      confirmOnPhoneTitle: 'Confirma en tu móvil',
      waitingValidation: 'Esperando confirmación…',
      confirmPaidButton: 'Ya he confirmado el pago',
      changeNumberButton: 'Cambiar número',
      rideFinishedLabel: 'Viaje terminado',
      payRideTitle: 'Pagar viaje',
      cashInstructionPrefix: 'Entrega',
      cashInstructionSuffix: 'en efectivo al conductor',
      numberLabelPrefix: 'Número',
      waveScanHint: 'Escanea este código QR con Wave',
      testCardNotice: 'Tarjeta de prueba (sin cargo real)',
      cardNumberLabel: 'Número de tarjeta',
      cardExpiryLabel: 'Caducidad',
      cardCvcLabel: 'CVC',
      paypalTestNotice: 'Pago simulado con PayPal para pruebas en España',
      paypalAccountLabel: 'Cuenta PayPal',
      paypalActionButton: 'Pagar con PayPal (simulado)',
      cashHandedButton: 'Efectivo entregado',
      sendRequestButton: 'Enviar solicitud',
      waveScannedButton: 'Escaneado con Wave',
      payNowButton: 'Pagar ahora',
      invalidPhoneError: 'Introduce un número de teléfono válido.',
      invalidCardError: 'Completa los datos de la tarjeta.',
      confirmPaymentError: 'No se pudo confirmar el pago. Inténtalo de nuevo.',
      waitingPassengerStartTitle: 'Esperando al pasajero…',
      waitingPassengerStartHint: 'El pasajero debe confirmar en su pantalla para iniciar el viaje.',
      passengerConfirmStartTitle: '¿Listos para iniciar el viaje?',
      passengerConfirmStartDesc: 'Tu conductor ha pulsado Iniciar viaje. Confirma para empezar el trayecto.',
      passengerConfirmStartBtn: 'Confirmar inicio de viaje',
      waitingPassengerFinishTitle: 'Esperando confirmación…',
      waitingPassengerFinishHint: 'El pasajero debe confirmar la llegada en su pantalla para finalizar.',
      passengerConfirmFinishTitle: '¿Habéis llegado al destino?',
      passengerConfirmFinishDesc: 'Tu conductor indica que el viaje ha terminado. Confirma para ver tu recibo y pagar.',
      passengerConfirmFinishBtn: 'Confirmar fin de viaje',
      notYetChatBtn: 'Todavía no · Chat',
      downloadReceiptBtn: 'Descargar recibo',
      receiptDownloadedBtn: 'Recibo descargado',
      receiptPaidTag: 'PAGADO',
      receiptCompletedTag: 'COMPLETADO',
      receiptTotalLabel: 'TOTAL DEL VIAJE',
      receiptDistanceLabel: 'Distancia',
      rateDriverTitle: 'Valora al conductor',
      rateDriverPlaceholder: 'Escribe una reseña para el conductor (opcional)...',
      submitReviewBtn: 'Enviar reseña',
      reviewSubmittedTitle: '¡Reseña enviada al conductor!',
      yourRatingLabel: 'Tu valoración',
      viewHistoryBtn: 'Ver historial',
      viewReceiptBtn: 'Recibo / Reseña',
      lastRideOptionsLabel: 'Último viaje terminado',
      liveMessagesSubtitle: 'Mensajes en directo',
      chatEmptyHint: 'Toca un mensaje rápido abajo para responder sin escribir.',
      chatPlaceholder: 'Escribir un mensaje...',
      passengerQuickReplies: ['Estoy fuera', 'Llego en 2 min', 'Llámame', 'Te espero en la esquina'],
      driverQuickReplies: ['Llego en 2 min', 'Estoy en la puerta', 'No te veo', 'Llámame'],
      backBtn: 'Volver',
      modeSwitcherTitle: 'Modo de la aplicación',
      modeButtonEspana: 'MODO ESPAÑA',
      modeButtonBamako: 'MODO BAMAKO',
      adminDashboardTitle: 'Panel Admin',
      adminTodayRides: 'Viajes hoy',
      adminOnlineDrivers: 'Conductores en línea',
      adminTotalRevenue: 'Ingresos completados',
      adminSosAlertSuffix: 'alerta(s) SOS activa(s)',
      adminPendingDriversTitle: 'Conductores pendientes',
      adminApproveBtn: 'Aprobar',
      displayNameLabel: 'Nombre visible',
      paymentPhoneLabel: 'Teléfono Bizum / móvil',
      myDriverVehicleLabel: 'Mi vehículo de conductor',
      saveChangesButton: 'Guardar cambios',
      savedLabel: 'Guardado',
      rideHistoryTitle: 'Historial de viajes',
      noHistoryHint: 'Tus viajes en Modo España aparecerán aquí.',
      signOutButton: 'Cerrar sesión',
      switchRoleSignOutBtn: 'Cerrar sesión y cambiar de rol',
      fixedRoleBanner: 'Rol fijo de cuenta',
      installApp: 'Instalar app',
      installIos: 'Instalar en iPhone',
      iosGuideTitle: 'Añadir a pantalla de inicio',
      iosSteps: [
        '1. Pulsa el botón Compartir abajo en Safari.',
        '2. Desliza y toca Añadir a pantalla de inicio.',
        '3. Confirma pulsando Añadir.',
      ],
      gotIt: 'Entendido',
      offlineBanner: 'Sin conexión a internet · Revisa tu red',
      backendErrorBanner: 'Error de conexión con el servidor Firebase',
      retryBtn: 'Reintentar',
      islandLabel: 'Isla',
      municipalityLabel: 'Municipio',
      ibanLabel: 'IBAN (opcional)',
      ibanPlaceholder: 'ES91 2100 0418 4502 0005 1332',
      availabilityLibre: 'LIBRE',
      availabilityOcupado: 'OCUPADO',
      taximeterLabel: 'Taxímetro oficial (€)',
      taximeterHint: 'Ajusta el importe final del taxímetro antes de terminar',
      estimatedLabel: 'Estimado',
      commissionLabel: 'Comisión 10%',
      nearby3kmLabel: 'libres < 3 km',
      welcomeHeroTitle: 'Tu taxi al instante',
      welcomeHeroSub: 'Seguro, rápido y con tarifa clara en todas las islas',
      welcomeStartBtn: 'Comenzar',
      signInWithGoogleBtn: 'Entrar con Google',
      tabHome: 'Casa',
      tabWork: 'Trabajo',
      tabFavorites: 'Favoritos',
      chooseVehicleTitle: 'Elige un vehículo',
      vehiclePassengersOne: '1 pasajero',
      vehiclePassengersGroup: 'Hasta 4 plazas',
      confirmOrderBtn: 'Confirmar',
      driverFoundTitle: '¡Conductor encontrado!',
      tripsCountSuffix: 'viajes',
      etaLabel: 'Llegada estimada',
      distanceLabel: 'Distancia',
      rideAmountLabel: 'Importe del viaje',
      paymentTitle: 'Pago',
      choosePaymentMethodTitle: 'Elige un método de pago',
      rateYourTripTitle: 'Valora tu viaje',
      rateYourTripPlaceholder: 'Escribe un comentario opcional...',
      sendBtn: 'Enviar',
      myProfileTitle: 'Mi perfil',
      menuMyTrips: 'Mis viajes',
      menuPaymentMethods: 'Métodos de pago',
      menuSavedAddresses: 'Direcciones favoritas',
      menuRegionMode: 'Modo y región',
      menuAccountSettings: 'Ajustes de cuenta',
      menuAdminPanel: 'Panel Admin',
      navHome: 'Inicio',
      navTrips: 'Viajes',
      navMessages: 'Mensajes',
      navProfile: 'Perfil',
      savedPlaceTapHint: 'Toca para guardar destino',
      savedPlaceClearBtn: 'Borrar dirección',
      noSavedAddressesHint: 'Guarda Casa, Trabajo o Favoritos para pedir en un toque.',
      noActiveMessagesHint: 'Abre un viaje activo para chatear en directo con tu conductor.',
    },
  },
  bamako: {
    mode: 'bamako',
    language: 'fr',
    speechLang: 'fr-FR',
    bannerText: 'BAMAKO • MALI',
    cityLabel: 'Bamako • Mali',
    mapCenter: { lat: 12.6392, lng: -8.0029, zoom: 13 },
    fallbackPickup: {
      lat: 12.6347,
      lng: -8.0273,
      label: 'ACI 2000, Bamako',
      city: 'bamako',
    },
    defaultCountryCode: '+223',
    phonePlaceholder: '70 00 00 00',
    paymentPhonePlaceholder: '+223 76 00 00 00',
    defaultPlatePlaceholder: 'BKO-1234',
    defaultLicensePlaceholder: 'ML-99887766',
    defaultVehicleBrand: 'Yamaha',
    defaultVehicleModel: 'Moto Yamaha',
    defaultVehicleColor: 'Noir',
    currency: 'FCFA',
    currencySymbol: 'FCFA',
    neighborhoods: BAMAKO_NEIGHBORHOODS,
    vehicles: [
      { id: 'moto', label: 'Moto', basePrice: 500, baseShort: '500 F', perKmPrice: 250, avgSpeedKmh: 28, defaultModel: 'Moto Yamaha', image: MOTO_IMG },
      { id: 'taxi', label: 'Taxi', basePrice: 1000, baseShort: '1.000 F', perKmPrice: 250, avgSpeedKmh: 22, defaultModel: 'Taxi Jaune', image: TAXI_IMG },
      { id: 'confort', label: 'Confort', basePrice: 1500, baseShort: '1.500 F', perKmPrice: 250, avgSpeedKmh: 24, defaultModel: 'Berline Clim', image: CONFORT_IMG },
    ],
    payments: BAMAKO_PAYMENTS,
    t: {
      heroTitle: 'Choisis ton compte',
      heroSubtitle: 'Les comptes Passager et Chauffeur sont strictement séparés.',
      chooseRolePrompt: 'Sélectionne ton rôle (connexion Google) :',
      rolePassengerGiant: 'JE SUIS PASSAGER',
      roleDriverGiant: 'JE SUIS CHAUFFEUR',
      rolePassengerSub: 'Commander un trajet',
      roleDriverSub: 'Recevoir des courses',
      rolePassenger: 'Passager',
      roleDriver: 'Chauffeur',
      quickTestTitle: 'Compte Test Rapide (Bamako)',
      quickTestSubtitle: 'Accès direct sans document pour tester sur 2 téléphones.',
      quickTestPassenger: 'Entrer comme Passager Test',
      quickTestDriver: 'Entrer comme Chauffeur Test',
      authCancelled: 'Connexion annulée. Appuie à nouveau pour continuer.',
      authError: 'Impossible de te connecter avec Google. Réessaie.',
      authPopupBlocked: 'Ton téléphone a bloqué la fenêtre Google. Appuie ci-dessous pour te connecter directement.',
      authInAppBrowser: 'Le navigateur intégré (WhatsApp/Instagram) bloque Google. Ouvre le menu (⋮ ou Partager) et choisis « Ouvrir dans Safari / Chrome ».',
      authRedirectBtn: 'Connexion directe avec Google',
      authDomainError: 'Domaine non autorisé pour la connexion Google',
      authNetworkError: 'Connexion Google impossible. Vérifie ton réseau mobile ou Wi‑Fi.',
      authConnectedAsPrefix: 'Google connecté :',
      authSwitchAccountBtn: 'Changer de compte',
      authCopyLinkBtn: 'Copier le lien pour Chrome / Safari',
      authLinkCopiedMsg: 'Lien copié. Ouvre-le dans Chrome ou Safari.',
      preparingAccount: 'Préparation du compte…',
      syncNote: 'Rôle verrouillé par compte et synchronisé en temps réel',
      roleConflictTitle: 'Ce compte est déjà enregistré avec un autre rôle',
      roleConflictContinueBtn: 'Entrer dans mon compte actuel',
      roleConflictResetBtn: 'Réinitialiser et m’inscrire avec le nouveau rôle',
      passengerRegTitle: 'Inscription Passager',
      passengerRegSubtitle: 'Uniquement tes informations de base pour commander.',
      driverRegTitle: 'Inscription Chauffeur',
      stepOfPrefix: 'Étape',
      stepWord: 'sur',
      firstNameLabel: 'Prénom',
      lastNameLabel: 'Nom',
      phoneLabel: 'Numéro de téléphone',
      passwordLabel: 'Mot de passe',
      profilePhotoOptLabel: 'Photo de profil (optionnelle)',
      facePhotoReqLabel: 'Photo du visage (obligatoire)',
      uploadPhotoBtn: 'Ajouter photo',
      changePhotoBtn: 'Changer photo',
      preferredPaymentLabel: 'Paiement préféré',
      nextStepBtn: 'Étape suivante',
      prevStepBtn: 'Retour',
      finishRegBtn: 'Terminer l’inscription',
      vehicleTypeLabel: 'Type de véhicule',
      brandLabel: 'Marque',
      modelLabel: 'Modèle',
      colorLabel: 'Couleur',
      yearLabel: 'Année',
      plateLabel: 'Matricule (obligatoire)',
      vehiclePhotoLabel: 'Photo du véhicule',
      companyLabel: 'Entreprise (ou "Indépendant")',
      companyPlaceholder: 'Indépendant',
      licenseNumberLabel: 'Numéro du permis de conduire',
      dniFrontLabel: 'Photo CNI / Pièce (recto)',
      dniBackLabel: 'Photo CNI / Pièce (verso)',
      licensePhotoLabel: 'Photo du permis de conduire',
      waitingVerifyTitle: 'En attente de vérification',
      waitingVerifyDesc: 'Tes documents sont en cours de vérification par l’administrateur avant la mise en ligne.',
      autoApproveTestBtn: 'Approuver automatiquement pour tester',
      missingRequiredError: 'Complète les champs obligatoires pour continuer.',
      settingsTitle: 'Paramètres',
      mapPickInstruction: 'Touche la carte pour placer ta destination',
      gpsLocationLabel: 'Ma position GPS',
      recenterLabel: 'Centrer sur ma position GPS',
      cancel: 'Annuler',
      whereToQuestion: 'Où aller ?',
      clearDestination: 'Effacer la destination',
      fromPrefix: 'Dès',
      availableShort: 'dispo',
      orderButton: 'Commander',
      orderError: 'Impossible d’envoyer la course. Réessaie.',
      chooseDestAndVehicleError: 'Choisis la destination et le véhicule',
      searchingTitle: 'On cherche ton chauffeur…',
      searchingHint: 'Dès qu’un chauffeur accepte, il apparaît ici avec alerte sonore.',
      callDriverWaiting: 'Appeler le chauffeur (en attente)',
      driverOnWay: 'Chauffeur en route',
      driverArrived: 'Ton chauffeur est arrivé',
      rideInProgress: 'Course en cours',
      toPrefix: 'Vers',
      pickupPrefix: 'Départ :',
      hereShort: 'Ici',
      details: 'Détails',
      viewDriverProfileHint: 'Touche pour voir le profil vérifié',
      viewOnMap: 'VOIR SUR LA CARTE',
      call: 'Appeler',
      noPhoneHint: 'Numéro non renseigné. Utilise Message.',
      message: 'Message',
      share: 'Partager',
      linkCopied: 'Lien de suivi copié.',
      sosTitle: 'Besoin d’aide urgente ?',
      sosDescription: 'Cette alerte signale ta course en cours avec ta position actuelle.',
      sendSos: 'Envoyer l’alerte SOS',
      callPolice: 'Appeler la police (17)',
      emergencyNumber: '17',
      sosSent: 'Alerte SOS enregistrée. Tu peux appeler le 17.',
      sosFallback: 'Appelle directement les secours.',
      close: 'Fermer',
      pointOnMap: 'Point sur la carte',
      newMessageFrom: 'Nouveau message de',
      driverDetailsTitle: 'Détails du chauffeur',
      verifiedDocBadge: 'Document vérifié',
      pendingDocBadge: 'Vérification en attente',
      experienceYearsSuffix: 'ans d’expérience',
      completedTripsSuffix: 'courses réalisées',
      reviewsTitle: 'Avis des passagers',
      sampleReviews: [
        { author: 'Amina T.', text: 'Très ponctuel et conduite prudente à ACI 2000.', rating: 5.0 },
        { author: 'Moussa K.', text: 'Connaît bien les quartiers de Bamako.', rating: 4.9 },
        { author: 'Fatoumata S.', text: 'Véhicule propre et tarif exact.', rating: 4.8 },
      ],
      shareModalTitle: 'Partager le trajet en direct',
      shareModalDesc: 'Ton proche verra ta position et les infos du chauffeur en temps réel sans compte.',
      shareWhatsappBtn: 'Envoyer sur WhatsApp',
      copyLinkBtn: 'Copier le lien',
      previewTrackBtn: 'Ouvrir le suivi en direct',
      trackStatusOnWay: 'EN ROUTE',
      trackStatusInRide: 'EN COURSE',
      trackStatusFinished: 'TRAJET TERMINÉ',
      trackEndedBanner: 'Trajet terminé - Position non partagée',
      trackLoading: 'Chargement du suivi en direct…',
      trackNotFound: 'Lien de suivi introuvable ou expiré.',
      trackLiveMapLabel: 'Position partagée en temps réel',
      whereGoingTitle: 'Où aller ?',
      pickupPointTitle: 'Point de départ',
      searchNeighborhoodPlaceholder: 'Chercher un quartier...',
      voiceUnavailable: 'Micro vocal indisponible sur ce navigateur.',
      voiceListening: 'Écoute en cours… dis le nom du quartier.',
      voiceNotHeard: 'Je n’ai pas entendu. Choisis un quartier ci-dessous.',
      voiceStartError: 'Impossible de démarrer le micro.',
      myGpsTitle: 'Ma position GPS',
      myGpsSubtitle: 'Localisation actuelle en direct',
      pickOnMapTitle: 'Choisir sur la carte',
      pickOnMapSubtitle: 'Place le repère avec ton doigt',
      noNeighborhoodFound: 'Aucun quartier trouvé pour',
      onlineLabel: 'EN LIGNE',
      offlineLabel: 'HORS LIGNE',
      onlineReadyPrefix: 'Prêt',
      driverOnlineWaiting: 'TU ES EN LIGNE - En attente de courses...',
      offlineHint: 'Touche pour recevoir des courses',
      verifyRequiredWarning: 'Compte en attente de vérification pour recevoir des courses.',
      soundOk: 'Son OK',
      testSound: 'Tester son',
      plateSavedPrefix: 'Matricule enregistré :',
      statusChangeError: 'Impossible de changer le statut.',
      rideAlreadyTaken: 'Course déjà prise',
      rideAcceptedNotice: 'Course acceptée',
      goToPassenger: 'Va chercher le passager',
      waitForPassenger: 'Attends le passager',
      driveToDestination: 'Conduis vers la destination',
      passengerLabel: 'Passager :',
      thenToPrefix: 'Puis vers :',
      btnArriving: 'Je suis arrivé',
      btnStartRide: 'Commencer la course',
      btnFinishRide: 'Terminer',
      todayLabel: 'Aujourd’hui :',
      rideSingular: 'course',
      ridePlural: 'courses',
      newRideAlert: 'NOUVELLE COURSE !',
      fromWord: 'De',
      toWord: 'Vers',
      acceptButton: 'Accepter',
      refuseButton: 'Refuser',
      youEarned: 'Tu as gagné',
      paymentPrefix: 'Paiement :',
      cashCollected: 'Espèces encaissées',
      backOnline: 'Retour en ligne',
      myEarningsTitle: 'Mes gains',
      noCompletedRides: 'Aucune course terminée pour le moment. Passe en ligne pour recevoir une demande.',
      payNowInRideBtn: 'Payer maintenant',
      paidStatusBadge: 'Payé',
      pendingPaymentBadge: 'Paiement en attente',
      driverWaitingPaymentTitle: 'En attente du paiement…',
      driverWaitingPaymentHint: 'Le passager finalise le paiement sur son téléphone. La confirmation apparaîtra ici en direct.',
      driverCollectCashTitle: 'Encaisser les espèces',
      driverCollectCashHint: 'Récupère le montant en espèces auprès du passager puis confirme ci-dessous.',
      driverPaymentReceivedTitle: 'Paiement reçu !',
      backOnlinePendingBtn: 'Retour en ligne (en attente)',
      earnedTodayPaidLabel: 'Encaissé aujourd’hui :',
      pendingCollectionLabel: 'À encaisser',
      howDriverReceivesTitle: 'Comment tu reçois les paiements',
      howDriverReceivesCash: 'Espèces : tu encaisses directement et tu confirmes « Espèces encaissées ».',
      howDriverReceivesDigital: 'Mobile / Wave : le passager paie dans son app (en trajet ou à l’arrivée) et c’est confirmé en direct ici.',
      backToActiveRideBtn: 'Retour au trajet',
      paymentSuccessTitle: 'Paiement réussi',
      thanksRiding: 'Merci d’avoir voyagé avec Bamada',
      receiptLabel: 'Reçu',
      paymentLabel: 'Paiement',
      vehicleLabel: 'Véhicule',
      driverLabel: 'Chauffeur',
      tripLabel: 'Trajet',
      newRideButton: 'Nouvelle course',
      confirmOnPhoneTitle: 'Confirme sur ton téléphone',
      waitingValidation: 'En attente de validation…',
      confirmPaidButton: 'J’ai confirmé le paiement',
      changeNumberButton: 'Modifier le numéro',
      rideFinishedLabel: 'Course terminée',
      payRideTitle: 'Régler la course',
      cashInstructionPrefix: 'Remets',
      cashInstructionSuffix: 'en espèces au chauffeur',
      numberLabelPrefix: 'Numéro',
      waveScanHint: 'Scanne ce code QR avec ton application Wave',
      testCardNotice: 'Carte de test uniquement',
      cardNumberLabel: 'Numéro de carte',
      cardExpiryLabel: 'Expiration',
      cardCvcLabel: 'Code CVC',
      paypalTestNotice: 'Paiement PayPal simulé',
      paypalAccountLabel: 'Compte PayPal',
      paypalActionButton: 'Payer avec PayPal',
      cashHandedButton: 'Paiement remis en espèces',
      sendRequestButton: 'Envoyer la demande',
      waveScannedButton: 'J’ai scanné avec Wave',
      payNowButton: 'Payer maintenant',
      invalidPhoneError: 'Entre un numéro de téléphone valide.',
      invalidCardError: 'Complète les informations de la carte.',
      confirmPaymentError: 'Impossible de confirmer le paiement. Réessaie.',
      waitingPassengerStartTitle: 'En attente du passager…',
      waitingPassengerStartHint: 'Le passager doit confirmer sur son écran pour démarrer la course.',
      passengerConfirmStartTitle: 'Prêt à démarrer la course ?',
      passengerConfirmStartDesc: 'Ton chauffeur a demandé à démarrer. Confirme pour lancer le trajet.',
      passengerConfirmStartBtn: 'Confirmer le départ',
      waitingPassengerFinishTitle: 'En attente de confirmation…',
      waitingPassengerFinishHint: 'Le passager doit confirmer l’arrivée sur son écran pour clôturer.',
      passengerConfirmFinishTitle: 'Vous êtes arrivés ?',
      passengerConfirmFinishDesc: 'Ton chauffeur indique que la course est terminée. Confirme pour accéder au reçu.',
      passengerConfirmFinishBtn: 'Confirmer la fin de course',
      notYetChatBtn: 'Pas encore · Chat',
      downloadReceiptBtn: 'Télécharger le reçu',
      receiptDownloadedBtn: 'Reçu téléchargé',
      receiptPaidTag: 'PAYÉ',
      receiptCompletedTag: 'TERMINÉ',
      receiptTotalLabel: 'TOTAL DE LA COURSE',
      receiptDistanceLabel: 'Distance',
      rateDriverTitle: 'Note ton chauffeur',
      rateDriverPlaceholder: 'Écris un avis pour le chauffeur (optionnel)...',
      submitReviewBtn: 'Envoyer l’avis',
      reviewSubmittedTitle: 'Avis envoyé au chauffeur !',
      yourRatingLabel: 'Ta note',
      viewHistoryBtn: 'Voir l’historique',
      viewReceiptBtn: 'Reçu / Avis',
      lastRideOptionsLabel: 'Dernière course terminée',
      liveMessagesSubtitle: 'Messages en direct',
      chatEmptyHint: 'Appuie sur un message rapide ci-dessous pour écrire sans taper.',
      chatPlaceholder: 'Écrire un message...',
      passengerQuickReplies: ['Je suis devant', 'J’arrive dans 2 min', 'Appelle-moi', 'Je t’attends au coin'],
      driverQuickReplies: ['J’arrive dans 2 min', 'Je suis devant', 'Je ne te vois pas', 'Appelle-moi'],
      backBtn: 'Retour',
      modeSwitcherTitle: 'Mode de l’application',
      modeButtonEspana: 'MODE TEST - ESPAGNE',
      modeButtonBamako: 'MODE BAMAKO',
      adminDashboardTitle: 'Tableau Admin',
      adminTodayRides: 'Courses aujourd’hui',
      adminOnlineDrivers: 'Chauffeurs en ligne',
      adminTotalRevenue: 'Revenu total terminé',
      adminSosAlertSuffix: 'alerte(s) SOS active(s)',
      adminPendingDriversTitle: 'Chauffeurs en attente',
      adminApproveBtn: 'Approuver',
      displayNameLabel: 'Nom affiché',
      paymentPhoneLabel: 'Numéro Mobile Money',
      myDriverVehicleLabel: 'Mon véhicule chauffeur',
      saveChangesButton: 'Enregistrer mes infos',
      savedLabel: 'Enregistré',
      rideHistoryTitle: 'Historique des courses',
      noHistoryHint: 'Tes courses apparaîtront ici dès ton premier trajet.',
      signOutButton: 'Déconnexion',
      switchRoleSignOutBtn: 'Se déconnecter et changer de rôle',
      fixedRoleBanner: 'Rôle fixe du compte',
      installApp: 'Installer l’app',
      installIos: 'Installer sur iPhone',
      iosGuideTitle: 'Ajouter à l’écran d’accueil',
      iosSteps: [
        '1. Appuie sur le bouton Partager en bas de Safari.',
        '2. Fais défiler et touche Sur l’écran d’accueil.',
        '3. Confirme en appuyant sur Ajouter.',
      ],
      gotIt: 'Compris',
      offlineBanner: 'Connexion perdue · Vérifie ton réseau',
      backendErrorBanner: 'Erreur de connexion au serveur Firebase',
      retryBtn: 'Réessayer',
      islandLabel: 'Île',
      municipalityLabel: 'Commune',
      ibanLabel: 'IBAN (optionnel)',
      ibanPlaceholder: 'ML...',
      availabilityLibre: 'LIBRE',
      availabilityOcupado: 'OCCUPÉ',
      taximeterLabel: 'Tarif compteur final',
      taximeterHint: 'Ajuste le montant final si nécessaire avant de terminer',
      estimatedLabel: 'Estimé',
      commissionLabel: 'Commission 10%',
      nearby3kmLabel: 'libres < 3 km',
      welcomeHeroTitle: 'Bougez à Bamako',
      welcomeHeroSub: 'Taxis, moto-taxis Jakarta et chauffeurs vérifiés à Bamako.',
      welcomeStartBtn: 'Commencer',
      signInWithGoogleBtn: 'Continuer avec Google',
      tabHome: 'Maison',
      tabWork: 'Travail',
      tabFavorites: 'Favoris',
      chooseVehicleTitle: 'Choisis un véhicule',
      vehiclePassengersOne: '1 passager',
      vehiclePassengersGroup: 'Jusqu’à 4 places',
      confirmOrderBtn: 'Confirmer',
      driverFoundTitle: 'Chauffeur trouvé !',
      tripsCountSuffix: 'courses',
      etaLabel: 'Arrivée estimée',
      distanceLabel: 'Distance',
      rideAmountLabel: 'Montant de la course',
      paymentTitle: 'Paiement',
      choosePaymentMethodTitle: 'Choisis un mode de paiement',
      rateYourTripTitle: 'Note ton trajet',
      rateYourTripPlaceholder: 'Ajoute un commentaire (optionnel)...',
      sendBtn: 'Envoyer',
      myProfileTitle: 'Mon profil',
      menuMyTrips: 'Mes trajets',
      menuPaymentMethods: 'Moyens de paiement',
      menuSavedAddresses: 'Adresses favorites',
      menuRegionMode: 'Mode et région',
      menuAccountSettings: 'Paramètres du compte',
      menuAdminPanel: 'Tableau Admin',
      navHome: 'Accueil',
      navTrips: 'Trajets',
      navMessages: 'Messages',
      navProfile: 'Profil',
      savedPlaceTapHint: 'Touche pour enregistrer',
      savedPlaceClearBtn: 'Effacer',
      noSavedAddressesHint: 'Enregistre Maison, Travail ou Favoris pour commander plus vite.',
      noActiveMessagesHint: 'Ouvre une course active pour discuter avec ton chauffeur.',
    },
  },
};

export function getConfigByMode(_mode: AppMode, _island?: CanaryIsland): AppModeConfig {
  return MODE_CONFIGS.bamako;
}

export function getCanaryIslandConfig(island: CanaryIsland): CanaryIslandMeta {
  return CANARY_ISLAND_CONFIGS[island] ?? CANARY_ISLAND_CONFIGS['Gran Canaria'];
}

export function getStoredCanaryIsland(): CanaryIsland {
  if (typeof window === 'undefined') return 'Gran Canaria';
  try {
    const saved = window.localStorage.getItem(CANARY_ISLAND_STORAGE_KEY);
    if (saved && CANARY_ISLANDS.includes(saved as CanaryIsland)) {
      return saved as CanaryIsland;
    }
  } catch {
    // Ignore storage restriction
  }
  return 'Gran Canaria';
}

export function saveCanaryIsland(island: CanaryIsland): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CANARY_ISLAND_STORAGE_KEY, island);
  } catch {
    // Ignore storage restriction
  }
}

const DEFAULT_MODE_MIGRATION_KEY = 'bamada_default_mode_v1';

export function getStoredAppMode(): AppMode {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEFAULT_MODE_MIGRATION_KEY, '1');
      window.localStorage.setItem(APP_MODE_STORAGE_KEY, 'bamako');
    } catch {
      // Ignore storage restriction
    }
  }
  return 'bamako';
}

export function saveAppMode(_mode: AppMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEFAULT_MODE_MIGRATION_KEY, '1');
    window.localStorage.setItem(APP_MODE_STORAGE_KEY, 'bamako');
  } catch {
    // Ignore storage restriction
  }
}

export const BAMAKORIDE_USER_STORAGE_KEY = 'bamakoride_user';

export interface StoredSessionUser {
  id: string;
  name: string;
  role: UserMode;
  phone: string;
}

export function getStoredSessionUser(): StoredSessionUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BAMAKORIDE_USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSessionUser>;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      parsed.id.length > 0 &&
      (parsed.role === 'passenger' || parsed.role === 'driver')
    ) {
      return {
        id: parsed.id,
        name: typeof parsed.name === 'string' ? parsed.name : '',
        role: parsed.role,
        phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      };
    }
  } catch {
    // Ignore storage restriction
  }
  return null;
}

export function saveSessionUser(user: StoredSessionUser): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BAMAKORIDE_USER_STORAGE_KEY, JSON.stringify(user));
    saveUserRole(user.role);
    console.log('USUARIO LOGUEADO:', user);
  } catch {
    // Ignore storage restriction
  }
}

export function clearSessionUser(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(BAMAKORIDE_USER_STORAGE_KEY);
    window.localStorage.removeItem(USER_ROLE_STORAGE_KEY);
  } catch {
    // Ignore storage restriction
  }
}

export function getStoredUserRole(): UserMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(USER_ROLE_STORAGE_KEY);
    if (saved === 'passenger' || saved === 'driver') {
      return saved;
    }
  } catch {
    // Ignore storage restriction
  }
  return null;
}

export function saveUserRole(role: UserMode | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (role) {
      window.localStorage.setItem(USER_ROLE_STORAGE_KEY, role);
    } else {
      window.localStorage.removeItem(USER_ROLE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function getModeVehicleOption(
  mode: AppMode,
  type: VehicleType
): VehicleOption {
  const cfg = getConfigByMode(mode);
  return cfg.vehicles.find((v) => v.id === type) ?? cfg.vehicles[0];
}

export function isPaymentAllowedInMode(
  mode: AppMode,
  method: PaymentMethod
): boolean {
  const cfg = getConfigByMode(mode);
  return cfg.payments.some((p) => p.id === method);
}

export function getSafePaymentForMode(
  mode: AppMode,
  preferred?: PaymentMethod
): PaymentMethod {
  if (preferred && isPaymentAllowedInMode(mode, preferred)) {
    return preferred;
  }
  return 'especes';
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  if (currency === 'EUR') {
    const fixed = (Math.round(amount * 100) / 100).toFixed(2).replace('.', ',');
    return `${fixed} €`;
  }
  const rounded = Math.round(amount);
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formatted} FCFA`;
}
