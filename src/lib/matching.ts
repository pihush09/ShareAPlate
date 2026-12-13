import { assessDonationSafety } from './foodSafety';
import type {
  Donation,
  DonationAllocation,
  MatchBreakdown,
  NgoRequirement,
  Organization,
} from '../types/database';

export const MATCH_SCORE_DISCLAIMER =
  'Compatibility scores assist matching based on NGO requirements, quantity compatibility, and geographic distance. They do not guarantee delivery success or food safety.';

/**
 * Computes great-circle distance in kilometers using the Haversine formula.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth radius in km
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export interface DonationMatchResult {
  donation: Donation;
  ngoOrg: Organization;
  requirement: NgoRequirement | null;
  breakdown: MatchBreakdown;
}

function isDonationOpen(donation: Donation, nowMs: number): boolean {
  if (Number(donation.available_quantity) <= 0) return false;
  if (!['AVAILABLE', 'REQUESTED'].includes(donation.status)) return false;
  if (new Date(donation.pickup_window_end).getTime() <= nowMs) return false;
  const safety = assessDonationSafety(donation, nowMs);
  return safety.isEligible;
}

/**
 * Calculates remaining unfilled requirement for an NGO based on active/completed
 * allocations created after the requirement was last updated.
 */
export function computeRemainingNgoRequirement(
  requirement: NgoRequirement | null,
  allocations: DonationAllocation[] = []
): number | null {
  if (!requirement) return null;
  const reqBase = Number(requirement.required_quantity);
  if (!Number.isFinite(reqBase) || reqBase <= 0) return 0;

  const reqUpdatedMs = new Date(requirement.updated_at || requirement.created_at).getTime();
  const fulfilledSinceRequirement = allocations
    .filter(
      (a) =>
        a.ngo_org_id === requirement.ngo_org_id &&
        a.status !== 'CANCELLED' &&
        new Date(a.created_at).getTime() >= reqUpdatedMs
    )
    .reduce((sum, a) => sum + Number(a.allocated_quantity), 0);

  return Math.max(0, Math.round((reqBase - fulfilledSinceRequirement) * 100) / 100);
}

function isDietaryCompatible(
  donation: Donation,
  requirement: NgoRequirement
): { compatible: boolean; reason?: string } {
  if (
    requirement.preferred_dietary === 'VEGETARIAN' &&
    (donation.dietary_type === 'NON_VEGETARIAN' || donation.dietary_type === 'MIXED')
  ) {
    return {
      compatible: false,
      reason: `Dietary restriction: NGO requires Vegetarian food, donation is ${donation.dietary_type}.`,
    };
  }
  if (requirement.preferred_dietary === 'VEGAN' && donation.dietary_type !== 'VEGAN') {
    return {
      compatible: false,
      reason: `Dietary restriction: NGO requires Vegan food, donation is ${donation.dietary_type}.`,
    };
  }

  // Check category-level veg vs non-veg mismatch even if preferred_dietary was left as ANY
  const reqCatLower = requirement.food_category_needed.toLowerCase();
  const donCatLower = donation.food_category.toLowerCase();
  if (
    reqCatLower.includes('(veg)') &&
    (donCatLower.includes('non-veg') || donation.dietary_type === 'NON_VEGETARIAN')
  ) {
    return {
      compatible: false,
      reason: 'Category dietary mismatch: NGO requested vegetarian meals.',
    };
  }

  // Check explicit allergen conflicts in special_dietary_notes
  const notes = (requirement.special_dietary_notes || '').toLowerCase();
  const allergens = (donation.allergen_info || '').toLowerCase();
  if (allergens && !allergens.includes('none')) {
    const restrictedPairs: Array<[string, string[]]> = [
      ['nut-free', ['nut', 'peanut', 'cashew', 'almond']],
      ['no nuts', ['nut', 'peanut', 'cashew', 'almond']],
      ['dairy-free', ['dairy', 'milk', 'curd', 'yogurt', 'ghee', 'butter', 'cheese']],
      ['gluten-free', ['gluten', 'wheat']],
    ];
    for (const [restriction, triggers] of restrictedPairs) {
      if (notes.includes(restriction) && triggers.some((t) => allergens.includes(t))) {
        return {
          compatible: false,
          reason: `Allergen restriction (${restriction}) conflicts with declared allergen "${donation.allergen_info}".`,
        };
      }
    }
  }

  return { compatible: true };
}

function isCategoryAndTypeCompatible(
  donation: Donation,
  requirement: NgoRequirement
): { compatible: boolean; score: number; reason: string } {
  const prefType = requirement.preferred_food_type;
  if (prefType !== 'BOTH' && donation.donation_type !== prefType) {
    return {
      compatible: false,
      score: 0,
      reason: `Incompatible food type: NGO accepts ${prefType} only, donation is ${donation.donation_type}.`,
    };
  }

  const reqCat = requirement.food_category_needed.trim().toLowerCase();
  const donCat = donation.food_category.trim().toLowerCase();

  // Type score: up to 12 pts
  const typePts = prefType === 'BOTH' || prefType === donation.donation_type ? 12 : 0;

  // Category alignment score: up to 16 pts
  if (reqCat === 'any' || reqCat === 'all' || reqCat === '') {
    return {
      compatible: true,
      score: typePts + 14 + 12, // 38/40
      reason: `Food type (${donation.donation_type}) and open category preference match.`,
    };
  }

  if (reqCat === donCat || donCat.includes(reqCat) || reqCat.includes(donCat)) {
    return {
      compatible: true,
      score: typePts + 16 + 12, // 40/40
      reason: `Exact category match ("${donation.food_category}") and dietary alignment.`,
    };
  }

  // Broad cooked meal family compatibility (e.g. Cooked Meals vs Buffet Surplus / Rice & Grains / Curries)
  const cookedMealFamily = [
    'cooked meals (veg)',
    'cooked meals (non-veg)',
    'rice & grains',
    'curries & gravies',
    'buffet surplus',
    'breakfast & snacks',
  ];
  const packagedGroceryFamily = [
    'dry grains & rice',
    'pulses & lentils',
    'fresh produce & groceries',
    'canned & jarred goods',
    'cooking oils & condiments',
  ];

  const bothCookedFamily = cookedMealFamily.includes(reqCat) && cookedMealFamily.includes(donCat);
  const bothPackagedFamily =
    packagedGroceryFamily.includes(reqCat) && packagedGroceryFamily.includes(donCat);

  if (bothCookedFamily || bothPackagedFamily) {
    return {
      compatible: true,
      score: typePts + 11 + 12, // 35/40
      reason: `Compatible ${donation.donation_type.toLowerCase()} category ("${donation.food_category}" aligns with "${requirement.food_category_needed}").`,
    };
  }

  // When NGO strictly wants one food type and a specific unrelated sub-category (e.g. Dairy vs Cooking Oils), exclude
  if (prefType !== 'BOTH') {
    return {
      compatible: false,
      score: 0,
      reason: `Incompatible category: NGO requires "${requirement.food_category_needed}", donation is "${donation.food_category}".`,
    };
  }

  // prefType === 'BOTH': e.g., Community Kitchen accepting both cooked meals and dry groceries
  return {
    compatible: true,
    score: typePts + 6 + 12, // 30/40
    reason: `NGO accepts both cooked and packaged food ("${donation.food_category}" fits secondary need).`,
  };
}

function canCollectInWindow(
  donation: Donation,
  requirement: NgoRequirement | null,
  nowMs: number
): boolean {
  const pickupEndMs = new Date(donation.pickup_window_end).getTime();
  const pickupStartMs = new Date(donation.pickup_window_start).getTime();
  const expiryMs = new Date(donation.expiry_at).getTime();

  if (pickupEndMs <= nowMs || expiryMs <= nowMs) {
    return false;
  }

  if (requirement?.required_by) {
    const requiredByMs = new Date(requirement.required_by).getTime();
    // NGO's required_by deadline already passed OR NGO needs food before the pickup window opens
    if (requiredByMs <= nowMs || requiredByMs < pickupStartMs) {
      return false;
    }
  }

  return true;
}

/**
 * Deterministic 100-Point Smart Matching Algorithm:
 * - NGO requirement compatibility: 40% (40 pts max)
 * - Food quantity compatibility:   35% (35 pts max)
 * - Geographic proximity:          25% (25 pts max)
 */
export function computeMatchBreakdown(
  donation: Donation,
  ngoOrg: Organization,
  requirement: NgoRequirement | null,
  nowMs = Date.now(),
  allocations: DonationAllocation[] = []
): MatchBreakdown | null {
  // 1. Verified NGOs only
  if (ngoOrg.role !== 'NGO' || ngoOrg.verification_status !== 'VERIFIED' || !ngoOrg.is_active) {
    return null;
  }

  // 2. Non-expired, safe, open donations only
  if (!isDonationOpen(donation, nowMs)) {
    return null;
  }

  // 3. Collection window eligibility
  if (!canCollectInWindow(donation, requirement, nowMs)) {
    return null;
  }

  const reasons: string[] = [];
  const donorAvailableQty = Number(donation.available_quantity);

  // 4. Requirement Eligibility & Score (40 pts max)
  let requirementScore = 0;
  let ngoRequiredQty: number | null = null;
  let ngoRemainingQty: number | null = null;

  if (requirement) {
    const dietaryCheck = isDietaryCompatible(donation, requirement);
    if (!dietaryCheck.compatible) {
      return null;
    }

    const catCheck = isCategoryAndTypeCompatible(donation, requirement);
    if (!catCheck.compatible) {
      return null;
    }

    ngoRequiredQty = Number(requirement.required_quantity);
    ngoRemainingQty = computeRemainingNgoRequirement(requirement, allocations);

    // If NGO's current demand is already 100% fulfilled, exclude from active recommendations
    if (ngoRemainingQty !== null && ngoRemainingQty <= 0) {
      return null;
    }

    requirementScore = Math.min(40, catCheck.score);
    reasons.push(`${catCheck.reason} (${requirementScore}/40 pts)`);
  } else {
    // Verified NGO without an active requirement record receives a conservative baseline
    requirementScore = 16;
    reasons.push(
      'Verified NGO with no active requirement profile configured — baseline requirement score (16/40 pts).'
    );
  }

  // 5. Food Quantity Compatibility (35 pts max)
  let quantityScore = 0;
  let recommendedAllocationQuantity = donorAvailableQty;

  if (ngoRemainingQty !== null && ngoRemainingQty > 0) {
    recommendedAllocationQuantity = Math.min(donorAvailableQty, ngoRemainingQty);
    if (donorAvailableQty >= ngoRemainingQty) {
      // Fulfils 100% of NGO remaining requirement without exceeding available quantity.
      // Tighter size fits score closer to 35; any full fulfillment scores >= 28/35.
      const fitRatio = ngoRemainingQty / donorAvailableQty;
      quantityScore = Math.round((28 + 7 * fitRatio) * 10) / 10;
      reasons.push(
        `Donation (${donorAvailableQty} ${donation.unit}) fulfils 100% of NGO's remaining demand (${ngoRemainingQty} ${requirement!.quantity_unit}); recommended allocation: ${recommendedAllocationQuantity} ${donation.unit} (${quantityScore}/35 pts).`
      );
    } else {
      // Partial allocation: donation covers part of NGO requirement
      const fulfillRatio = donorAvailableQty / ngoRemainingQty;
      quantityScore = Math.round(fulfillRatio * 27 * 10) / 10;
      reasons.push(
        `Partial match: ${donorAvailableQty} ${donation.unit} covers ${Math.round(
          fulfillRatio * 100
        )}% of NGO's remaining ${ngoRemainingQty} ${requirement!.quantity_unit} need (${quantityScore}/35 pts).`
      );
    }
  } else {
    quantityScore = donorAvailableQty >= 20 ? 18 : 12;
    reasons.push(
      `Quantity baseline (${donorAvailableQty} ${donation.unit} available; NGO has not set target quantity) (${quantityScore}/35 pts).`
    );
  }

  // 6. Geographic Proximity via Haversine (25 pts max)
  let proximityScore = 0;
  let distanceKm: number | null = null;
  const maxRadiusKm = requirement?.preferred_radius_km ?? 20;

  const donLat = donation.latitude ?? donation.donor_org?.latitude ?? null;
  const donLon = donation.longitude ?? donation.donor_org?.longitude ?? null;
  const ngoLat = ngoOrg.latitude;
  const ngoLon = ngoOrg.longitude;

  if (donLat != null && donLon != null && ngoLat != null && ngoLon != null) {
    distanceKm = haversineDistanceKm(donLat, donLon, ngoLat, ngoLon);
    // Exclude NGOs far outside their stated collection radius (> max(radius * 1.5, 50 km))
    if (requirement && distanceKm > Math.max(maxRadiusKm * 1.5, 50)) {
      return null;
    }

    if (distanceKm <= maxRadiusKm) {
      // Strictly monotonic: 25 at 0 km down to 12 at maxRadiusKm
      const ratio = 1 - distanceKm / Math.max(1, maxRadiusKm);
      proximityScore = Math.round((12 + ratio * 13) * 10) / 10;
      reasons.push(
        `Within ${maxRadiusKm} km collection radius (${distanceKm.toFixed(1)} km away) (${proximityScore}/25 pts).`
      );
    } else if (distanceKm <= 50) {
      const ratio = 1 - (distanceKm - maxRadiusKm) / Math.max(1, 50 - maxRadiusKm);
      proximityScore = Math.round(Math.max(1, ratio * 11) * 10) / 10;
      reasons.push(
        `Outside preferred ${maxRadiusKm} km radius (${distanceKm.toFixed(1)} km away) (${proximityScore}/25 pts).`
      );
    } else {
      proximityScore = 0;
      reasons.push(`Far distance (${distanceKm.toFixed(1)} km > 50 km) (0/25 pts).`);
    }
  } else {
    const donCity = donation.donor_org?.city?.trim().toLowerCase();
    const ngoCity = ngoOrg.city?.trim().toLowerCase();
    if (donCity && ngoCity && donCity === ngoCity) {
      proximityScore = 10;
      reasons.push(
        `Same city (${ngoOrg.city}); exact GPS coordinates not set (10/25 pts).`
      );
    } else {
      proximityScore = 0;
      reasons.push('GPS coordinates unavailable for Haversine distance (0/25 pts).');
    }
  }

  const totalScore = Math.min(
    100,
    Math.round((requirementScore + quantityScore + proximityScore) * 10) / 10
  );

  return {
    requirementScore,
    quantityScore,
    proximityScore,
    totalScore,
    distanceKm,
    ngoRequiredQuantity: ngoRequiredQty,
    ngoRemainingQuantity: ngoRemainingQty,
    donorAvailableQuantity: donorAvailableQty,
    recommendedAllocationQuantity,
    reasons,
    disclaimer: MATCH_SCORE_DISCLAIMER,
  };
}

export function getBestDonationsForNgo(
  donations: Donation[],
  ngoOrg: Organization,
  requirements: NgoRequirement[],
  nowMs = Date.now(),
  allocations: DonationAllocation[] = []
): DonationMatchResult[] {
  const activeReq = requirements.find((r) => r.ngo_org_id === ngoOrg.id && r.is_active) ?? null;
  const results: DonationMatchResult[] = [];

  for (const donation of donations) {
    const breakdown = computeMatchBreakdown(donation, ngoOrg, activeReq, nowMs, allocations);
    if (breakdown) {
      results.push({ donation, ngoOrg, requirement: activeReq, breakdown });
    }
  }

  return results.sort((a, b) => b.breakdown.totalScore - a.breakdown.totalScore);
}

export function getBestNgosForDonation(
  donation: Donation,
  ngoOrgs: Organization[],
  requirements: NgoRequirement[],
  nowMs = Date.now(),
  allocations: DonationAllocation[] = []
): DonationMatchResult[] {
  const results: DonationMatchResult[] = [];

  for (const ngoOrg of ngoOrgs) {
    const activeReq = requirements.find((r) => r.ngo_org_id === ngoOrg.id && r.is_active) ?? null;
    const breakdown = computeMatchBreakdown(donation, ngoOrg, activeReq, nowMs, allocations);
    if (breakdown) {
      results.push({ donation, ngoOrg, requirement: activeReq, breakdown });
    }
  }

  return results.sort((a, b) => b.breakdown.totalScore - a.breakdown.totalScore);
}
