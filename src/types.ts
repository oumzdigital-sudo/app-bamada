export type AppMode = 'espana' | 'bamako';

export type CurrencyCode = 'EUR' | 'FCFA';

export type VehicleType = 'moto' | 'taxi' | 'confort';

export type PaymentMethod =
  | 'especes'
  | 'orange_money'
  | 'moov_money'
  | 'wave'
  | 'bizum'
  | 'carte'
  | 'paypal';

export type PaymentStatus = 'pending' | 'pago_en_attente' | 'paid';

export type PaymentRecordStatus = 'en_attente' | 'payé' | 'échoué';

export interface PaymentRecord {
  id: string;
  rideId: string;
  passengerId: string;
  driverId: string;
  amount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  status: PaymentRecordStatus;
  externalRef: string;
  checkoutUrl: string;
  provider: 'paydunya' | 'manual';
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export type CityZone = 'bamako' | 'las_palmas' | 'gps';

export type CanaryIsland =
  | 'Tenerife'
  | 'Gran Canaria'
  | 'Lanzarote'
  | 'Fuerteventura'
  | 'La Palma'
  | 'La Gomera'
  | 'El Hierro';

export type DriverAvailability = 'libre' | 'ocupado' | 'offline';

export type RideStatus =
  | 'searching'
  | 'accepted'
  | 'arriving'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type UserMode = 'passenger' | 'driver';

export type CountryCode = '+223' | '+229' | '+34';

export type LandmarkIconName =
  | 'building'
  | 'landmark'
  | 'shopping'
  | 'trees'
  | 'plane'
  | 'home'
  | 'compass'
  | 'waves'
  | 'sun'
  | 'store'
  | 'navigation';

export interface LatLngPoint {
  lat: number;
  lng: number;
  label: string;
  city: CityZone;
}

export interface Neighborhood extends LatLngPoint {
  id: string;
  subtitle: string;
  icon: LandmarkIconName;
}

export interface VehicleOption {
  id: VehicleType;
  label: string;
  basePrice: number;
  baseShort: string;
  perKmPrice: number;
  avgSpeedKmh: number;
  defaultModel: string;
  image: string;
}

export interface PaymentOption {
  id: PaymentMethod;
  label: string;
  shortLabel: string;
  tag?: string;
  accentBg: string;
  accentText: string;
  requiresPhone?: boolean;
}

export interface FirestoreTimestampLike {
  toMillis: () => number;
  toDate: () => Date;
}

export interface UserProfile {
  uid: string;
  role: UserMode;
  displayName: string;
  firstName: string;
  lastName: string;
  photoUrl: string;
  vehicleType: VehicleType;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleColor: string;
  vehicleYear: string;
  vehiclePlate: string;
  vehiclePhotoUrl: string;
  company: string;
  driverVerified: boolean;
  experienceYears: number;
  isOnline: boolean;
  rating: number;
  completedRides: number;
  defaultPayment: PaymentMethod;
  lastLat: number;
  lastLng: number;
  island?: CanaryIsland;
  municipality?: string;
  availabilityStatus?: DriverAvailability;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  countryCode: CountryCode;
  paymentPhone: string;
  passwordHash: string;
  iban?: string;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface DriverDocuments {
  uid: string;
  company: string;
  licenseNumber: string;
  dniFrontPhoto: string;
  dniBackPhoto: string;
  licensePhoto: string;
  verificationStatus: 'pending' | 'approved' | 'rejected';
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface Ride {
  id: string;
  mode?: AppMode;
  currency?: CurrencyCode;
  passengerId: string;
  passengerName: string;
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLabel: string;
  dropoffLat: number;
  dropoffLng: number;
  city: CityZone;
  island?: CanaryIsland;
  municipality?: string;
  vehicleType: VehicleType;
  distanceKm: number;
  durationMin: number;
  priceFcfa: number;
  estimatedPrice?: number;
  finalPrice?: number;
  commissionAmount?: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef: string;
  status: RideStatus;
  shareToken: string;
  shareEnabled: boolean;
  driverId: string;
  driverName: string;
  driverPhone: string;
  driverPaymentPhone?: string;
  driverPhoto: string;
  driverPlate: string;
  driverModel: string;
  driverColor: string;
  driverVehiclePhoto: string;
  driverCompany: string;
  driverExperienceYears: number;
  driverCompletedRides: number;
  driverVerified: boolean;
  driverRating: number;
  driverLat: number;
  driverLng: number;
  sosTriggered: boolean;
  driverStartRequested?: boolean;
  passengerStartConfirmed?: boolean;
  driverFinishRequested?: boolean;
  passengerFinishConfirmed?: boolean;
  reviewRating?: number;
  reviewComment?: string;
  reviewedAt?: FirestoreTimestampLike | null;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface RideMessage {
  id: string;
  rideId: string;
  senderId: string;
  senderName: string;
  text: string;
  isRead: boolean;
  createdAt?: FirestoreTimestampLike | null;
}

export interface PublicTrack {
  shareToken: string;
  rideId: string;
  passengerId: string;
  driverId: string;
  mode: AppMode;
  currency: CurrencyCode;
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLabel: string;
  dropoffLat: number;
  dropoffLng: number;
  vehicleType: VehicleType;
  priceFcfa: number;
  paymentMethod: PaymentMethod;
  status: RideStatus;
  shareEnabled: boolean;
  driverName: string;
  driverPhoto: string;
  driverRating: number;
  driverPlate: string;
  driverModel: string;
  driverColor: string;
  driverVehiclePhoto: string;
  driverLat: number;
  driverLng: number;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface GpsPosition {
  lat: number;
  lng: number;
  accuracy: number;
}

export type GpsStatus = 'locating' | 'live' | 'fallback';

export type AppTheme = 'light' | 'dark';

export interface FavoriteDriver {
  driverId: string;
  driverName: string;
  driverPhoto: string;
  driverPlate: string;
  driverModel: string;
  driverColor: string;
  driverRating: number;
  driverPhone: string;
  lastRideId: string;
  tripsCount: number;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface DirectThread {
  id: string;
  threadId: string;
  passengerId: string;
  driverId: string;
  passengerName: string;
  driverName: string;
  driverPhoto: string;
  driverPlate: string;
  lastMessageText: string;
  lastMessageSenderId: string;
  lastMessageAt?: FirestoreTimestampLike | null;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface DirectMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  text: string;
  isRead: boolean;
  createdAt?: FirestoreTimestampLike | null;
}
