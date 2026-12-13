import type { Donation, DonationType, PackagingCondition } from '../types/database';

export const FOOD_SAFETY_DISCLAIMER =
  'Availability does not guarantee food safety. Recipient organizations must inspect and independently assess food before accepting and distributing it.';

export const COOKED_CATEGORIES = [
  'Cooked Meals (Veg)',
  'Cooked Meals (Non-Veg)',
  'Rice & Grains',
  'Curries & Gravies',
  'Bakery & Breads',
  'Breakfast & Snacks',
  'Buffet Surplus',
] as const;

export const PACKAGED_CATEGORIES = [
  'Dry Grains & Rice',
  'Pulses & Lentils',
  'Canned & Jarred Goods',
  'Packaged Snacks & Biscuits',
  'Dairy & Beverages (Sealed)',
  'Fresh Produce & Groceries',
  'Cooking Oils & Condiments',
] as const;

export const STORAGE_CONDITIONS = [
  'Hot-held above 60°C in insulated containers',
  'Refrigerated at or below 5°C',
  'Frozen at or below -18°C',
  'Cool dry ambient storage (below 25°C)',
  'Room temperature (freshly prepared, < 2 hours)',
  'Room temperature (extended / unrefrigerated)',
] as const;

export interface SafetyAssessment {
  isEligible: boolean;
  isExpired: boolean;
  hasAdequateStorage: boolean;
  hasIntactPackaging: boolean;
  warnings: string[];
  blockingReasons: string[];
  remainingMs: number;
  remainingLabel: string;
  urgencyLevel: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW' | 'EXPIRED';
}

export function formatRemainingTime(expiryIso: string, nowMs = Date.now()): {
  remainingMs: number;
  label: string;
} {
  const expiryMs = new Date(expiryIso).getTime();
  if (Number.isNaN(expiryMs)) {
    return { remainingMs: -1, label: 'Invalid expiry' };
  }
  const diff = expiryMs - nowMs;
  if (diff <= 0) {
    return { remainingMs: diff, label: 'Expired' };
  }
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) {
    return { remainingMs: diff, label: `${days}d ${hours}h left` };
  }
  if (hours > 0) {
    return { remainingMs: diff, label: `${hours}h ${mins}m left` };
  }
  return { remainingMs: diff, label: `${mins}m left` };
}

export function isStorageAdequate(donation: Pick<Donation, 'donation_type' | 'storage_condition' | 'prepared_at'>): {
  adequate: boolean;
  warning?: string;
} {
  const storage = (donation.storage_condition || '').trim().toLowerCase();
  if (!storage || storage.length < 3) {
    return { adequate: false, warning: 'Missing storage condition details.' };
  }

  if (donation.donation_type === 'COOKED') {
    const isExtendedRoomTemp =
      storage.includes('extended') ||
      storage.includes('unrefrigerated') ||
      storage.includes('inadequate') ||
      storage === 'none';

    if (isExtendedRoomTemp) {
      return {
        adequate: false,
        warning: 'Inadequate storage reported for cooked food (extended unrefrigerated room temperature).',
      };
    }

    if (storage.includes('room temperature') && donation.prepared_at) {
      const hoursSincePrep = (Date.now() - new Date(donation.prepared_at).getTime()) / 3600000;
      if (hoursSincePrep > 2) {
        return {
          adequate: false,
          warning: 'Cooked food at room temperature for over 2 hours requires strict thermal inspection.',
        };
      }
    }
  }

  return { adequate: true };
}

export function isPackagingEligible(
  donationType: DonationType,
  packagingCondition: PackagingCondition | null
): { intact: boolean; warning?: string } {
  if (donationType !== 'PACKAGED') {
    return { intact: true };
  }
  if (!packagingCondition) {
    return { intact: false, warning: 'Packaging condition is missing.' };
  }
  if (packagingCondition === 'OPENED' || packagingCondition === 'DAMAGED') {
    return {
      intact: false,
      warning: `Packaging marked as ${packagingCondition.toLowerCase()} — excluded from automated matching.`,
    };
  }
  return { intact: true };
}

export function assessDonationSafety(donation: Donation, nowMs = Date.now()): SafetyAssessment {
  const { remainingMs, label } = formatRemainingTime(donation.expiry_at, nowMs);
  const isExpired = remainingMs <= 0 || donation.status === 'EXPIRED';
  const storageCheck = isStorageAdequate(donation);
  const packagingCheck = isPackagingEligible(donation.donation_type, donation.packaging_condition);

  const warnings: string[] = [];
  const blockingReasons: string[] = [];

  if (isExpired) {
    blockingReasons.push('Food has passed its safe consumption deadline or expiry date.');
  }
  if (donation.safety_flagged) {
    blockingReasons.push(donation.flag_reason || 'Flagged for safety review by an administrator.');
  }
  if (!donation.safety_declaration_accepted) {
    blockingReasons.push('Mandatory donor food-handling declaration not completed.');
  }
  if (!storageCheck.adequate && storageCheck.warning) {
    blockingReasons.push(storageCheck.warning);
  } else if (storageCheck.warning) {
    warnings.push(storageCheck.warning);
  }
  if (!packagingCheck.intact && packagingCheck.warning) {
    blockingReasons.push(packagingCheck.warning);
  }
  if (donation.packaging_condition === 'MINOR_DENT_UNOPENED') {
    warnings.push('Minor packaging dent noted (unopened); inspect seal integrity before distribution.');
  }

  let urgencyLevel: SafetyAssessment['urgencyLevel'] = 'LOW';
  if (isExpired) {
    urgencyLevel = 'EXPIRED';
  } else {
    const hoursLeft = remainingMs / 3600000;
    if (hoursLeft <= 2) urgencyLevel = 'CRITICAL';
    else if (hoursLeft <= 6) urgencyLevel = 'HIGH';
    else if (hoursLeft <= 24) urgencyLevel = 'MODERATE';
    else urgencyLevel = 'LOW';
  }

  return {
    isEligible: blockingReasons.length === 0,
    isExpired,
    hasAdequateStorage: storageCheck.adequate,
    hasIntactPackaging: packagingCheck.intact,
    warnings,
    blockingReasons,
    remainingMs,
    remainingLabel: label,
    urgencyLevel,
  };
}

export interface DonationFormValidationInput {
  donation_type: DonationType;
  title: string;
  food_category: string;
  total_quantity: number;
  unit: string;
  approximate_weight_kg?: number | null;
  prepared_at?: string | null;
  manufacturing_date?: string | null;
  expiry_at: string;
  storage_condition: string;
  packaging_condition?: PackagingCondition | null;
  pickup_address: string;
  pickup_window_start: string;
  pickup_window_end: string;
  safety_declaration_accepted: boolean;
}

export function validateDonationInput(input: DonationFormValidationInput, nowMs = Date.now()): string[] {
  const errors: string[] = [];

  if (!input.title || input.title.trim().length < 2) {
    errors.push('Food or product title must be at least 2 characters.');
  }
  if (!input.food_category || input.food_category.trim().length < 2) {
    errors.push('Please select a food or product category.');
  }
  if (!Number.isFinite(input.total_quantity) || input.total_quantity <= 0) {
    errors.push('Quantity must be a positive number greater than zero.');
  }
  if (input.approximate_weight_kg != null && input.approximate_weight_kg <= 0) {
    errors.push('Approximate weight (kg) must be greater than zero when provided.');
  }
  if (!input.storage_condition || input.storage_condition.trim().length < 3) {
    errors.push('Storage condition is required.');
  }
  if (!input.pickup_address || input.pickup_address.trim().length < 5) {
    errors.push('Pickup address is required.');
  }

  const expiryMs = new Date(input.expiry_at).getTime();
  if (Number.isNaN(expiryMs)) {
    errors.push('Valid safe consumption deadline / expiry date is required.');
  } else if (expiryMs <= nowMs) {
    errors.push('Expiry / safe consumption deadline must be in the future.');
  }

  if (input.donation_type === 'COOKED') {
    if (!input.prepared_at) {
      errors.push('Preparation date and time are required for cooked food.');
    } else {
      const prepMs = new Date(input.prepared_at).getTime();
      if (Number.isNaN(prepMs)) {
        errors.push('Preparation timestamp is invalid.');
      } else if (!Number.isNaN(expiryMs) && expiryMs <= prepMs) {
        errors.push('Safe consumption deadline must be later than the preparation time.');
      }
    }
  } else {
    if (!input.packaging_condition) {
      errors.push('Packaging condition is required for packaged food.');
    } else if (input.packaging_condition === 'OPENED' || input.packaging_condition === 'DAMAGED') {
      errors.push('Opened or damaged packaged items cannot be listed for redistribution.');
    }
    if (input.manufacturing_date && !Number.isNaN(expiryMs)) {
      const mfgMs = new Date(input.manufacturing_date).getTime();
      if (!Number.isNaN(mfgMs) && expiryMs <= mfgMs) {
        errors.push('Expiry/best-before date must be after the manufacturing date.');
      }
    }
  }

  const startMs = new Date(input.pickup_window_start).getTime();
  const endMs = new Date(input.pickup_window_end).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    errors.push('Available pickup window start and end times are required.');
  } else if (endMs < startMs) {
    errors.push('Pickup window end time must be after start time.');
  }

  if (!input.safety_declaration_accepted) {
    errors.push('You must accept the mandatory donor food-handling and accuracy declaration.');
  }

  return errors;
}
