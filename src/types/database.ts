export type UserRole = 'DONOR' | 'NGO' | 'ADMIN';

export type OrganizationType =
  | 'RESTAURANT'
  | 'HOTEL_HOSTEL'
  | 'WEDDING_VENUE'
  | 'COLLEGE_CANTEEN'
  | 'FOOD_RETAILER'
  | 'SUPERMARKET'
  | 'NGO'
  | 'CHARITY'
  | 'COMMUNITY_KITCHEN';

export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type DonationType = 'COOKED' | 'PACKAGED';

export type DietaryType =
  | 'VEGETARIAN'
  | 'NON_VEGETARIAN'
  | 'VEGAN'
  | 'MIXED'
  | 'NOT_APPLICABLE';

export type QuantityUnit = 'servings' | 'kg' | 'grams' | 'litres' | 'packets' | 'boxes';

export type PackagingCondition =
  | 'SEALED_INTACT'
  | 'MINOR_DENT_UNOPENED'
  | 'OPENED'
  | 'DAMAGED';

export type DonationStatus =
  | 'AVAILABLE'
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'PICKUP_SCHEDULED'
  | 'COLLECTED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export type RequestStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'PARTIALLY_ALLOCATED'
  | 'REJECTED'
  | 'CANCELLED';

export type AllocationStatus =
  | 'ACCEPTED'
  | 'PICKUP_SCHEDULED'
  | 'COLLECTED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Organization {
  id: string;
  owner_id: string;
  role: 'DONOR' | 'NGO';
  org_type: OrganizationType;
  name: string;
  registration_number: string | null;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pin_code: string;
  latitude: number | null;
  longitude: number | null;
  description: string;
  verification_status: VerificationStatus;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrganizationVerification {
  id: string;
  organization_id: string;
  document_type: string;
  document_name: string;
  document_url: string | null;
  registration_details: string;
  submitted_by: string;
  reviewed_by: string | null;
  status: VerificationStatus;
  reviewer_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DonationImage {
  id: string;
  donation_id: string;
  image_url: string;
  storage_path: string | null;
  is_primary: boolean;
  created_at: string;
}

export interface Donation {
  id: string;
  donor_org_id: string;
  created_by: string;
  donation_type: DonationType;
  title: string;
  description: string;
  food_category: string;
  dietary_type: DietaryType;
  total_quantity: number;
  available_quantity: number;
  unit: QuantityUnit;
  approximate_weight_kg: number | null;
  prepared_at: string | null;
  manufacturing_date: string | null;
  expiry_at: string;
  storage_condition: string;
  packaging_condition: PackagingCondition | null;
  allergen_info: string;
  handling_instructions: string;
  pickup_address: string;
  latitude: number | null;
  longitude: number | null;
  pickup_window_start: string;
  pickup_window_end: string;
  safety_declaration_accepted: boolean;
  safety_flagged: boolean;
  flag_reason: string | null;
  status: DonationStatus;
  created_at: string;
  updated_at: string;
  donor_org?: Organization;
  images?: DonationImage[];
}

export interface NgoRequirement {
  id: string;
  ngo_org_id: string;
  created_by: string;
  food_category_needed: string;
  required_quantity: number;
  quantity_unit: QuantityUnit;
  people_to_serve: number;
  preferred_radius_km: number;
  preferred_food_type: 'COOKED' | 'PACKAGED' | 'BOTH';
  preferred_dietary: 'VEGETARIAN' | 'VEGAN' | 'ANY';
  required_by: string;
  special_dietary_notes: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  ngo_org?: Organization;
}

export interface MatchBreakdown {
  requirementScore: number; // max 40
  quantityScore: number; // max 35
  proximityScore: number; // max 25
  totalScore: number; // 0..100
  distanceKm: number | null;
  ngoRequiredQuantity: number | null;
  ngoRemainingQuantity: number | null;
  donorAvailableQuantity: number;
  recommendedAllocationQuantity: number;
  reasons: string[];
  disclaimer: string;
}

export interface DonationRequest {
  id: string;
  donation_id: string;
  ngo_org_id: string;
  requested_by: string;
  requested_quantity: number;
  message: string;
  status: RequestStatus;
  match_score: number | null;
  match_breakdown: MatchBreakdown | null;
  created_at: string;
  updated_at: string;
  ngo_org?: Organization;
  donation?: Donation;
}

export interface DonationAllocation {
  id: string;
  donation_id: string;
  request_id: string | null;
  ngo_org_id: string;
  donor_org_id: string;
  allocated_quantity: number;
  status: AllocationStatus;
  donor_handover_confirmed_at: string | null;
  ngo_receipt_confirmed_at: string | null;
  created_at: string;
  updated_at: string;
  ngo_org?: Organization;
  donor_org?: Organization;
  donation?: Donation;
  pickup_schedule?: PickupSchedule;
}

export interface PickupSchedule {
  id: string;
  allocation_id: string;
  donation_id: string;
  donor_org_id: string;
  ngo_org_id: string;
  scheduled_for: string;
  pickup_contact_name: string;
  pickup_contact_phone: string;
  vehicle_notes: string;
  pickup_instructions: string;
  scheduled_by: string;
  status: 'SCHEDULED' | 'RESCHEDULED' | 'COMPLETED' | 'CANCELLED';
  created_at: string;
  updated_at: string;
}

export interface DonationStatusHistory {
  id: string;
  donation_id: string;
  allocation_id: string | null;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  notes: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  organization_id: string | null;
  type: string;
  title: string;
  message: string;
  link_path: string | null;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ImpactRecord {
  id: string;
  allocation_id: string;
  donation_id: string;
  donor_org_id: string;
  ngo_org_id: string;
  donation_type: DonationType;
  quantity_delivered: number;
  unit: QuantityUnit;
  weight_kg: number | null;
  confirmed_at: string;
  is_verified_delivery: boolean;
  created_at: string;
}
