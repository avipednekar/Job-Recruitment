import {
  LOCATION_PREFIX_PATTERN,
  INDIA_LABEL,
  INDIA_STATE_TERMS,
  INDIA_LOCATION_PARTS,
} from "./constants.js";

export const normalizeText = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const uniqueValues = (values = []) => [...new Set(values.filter(Boolean))];

export const splitLocationParts = (value = "") =>
  uniqueValues(
    String(value)
      .split(/[,/;()|-]+/)
      .map((part) => normalizeText(part))
      .filter(Boolean),
  );

export const splitLocationTokens = (value = "") =>
  uniqueValues(
    String(value)
      .split(/[,/|()-]+/)
      .map((part) => normalizeText(String(part).replace(LOCATION_PREFIX_PATTERN, "")))
      .filter((part) => part && part !== INDIA_LABEL),
  );

export const classifyLocationTokens = (value = "") => {
  const parts = splitLocationTokens(value);
  const localityTerms = [];
  const broaderTerms = [];

  parts.forEach((part) => {
    if (INDIA_STATE_TERMS.has(part) || INDIA_LOCATION_PARTS.has(part)) {
      broaderTerms.push(part);
    } else {
      localityTerms.push(part);
    }
  });

  return { localityTerms, broaderTerms };
};

export const resolveSearchLocationTerms = (location = "") => {
  const { localityTerms, broaderTerms } = classifyLocationTokens(location);

  if (localityTerms.length >= 2) {
    return [...localityTerms.slice(-2), ...broaderTerms.slice(-1)];
  }
  if (localityTerms.length === 1) {
    return [...localityTerms, ...broaderTerms.slice(-1)];
  }
  return broaderTerms.slice(-1);
};

export const getExternalJobLocationText = (job) => normalizeText(job?.location || "");

export const isIndiaLocation = (value = "") =>
  splitLocationParts(value).some((part) => INDIA_LOCATION_PARTS.has(part) || INDIA_STATE_TERMS.has(part));

export const isIndiaExternalJob = (job) => isStrictlyIndiaJob(job?.location || "");

const FOREIGN_RESTRICTION_PATTERN =
  /\b(usa|united states|u\.s\.|us\b|uk\b|united kingdom|germany|deutschland|berlin|hamburg|munich|frankfurt|france|paris|canada|toronto|vancouver|japan|tokyo|colombia|bogota|brazil|sao paulo|australia|sydney|melbourne|spain|madrid|barcelona|netherlands|amsterdam|singapore|ireland|dublin|poland|warsaw|italy|rome|milan|sweden|stockholm|switzerland|zurich|austria|vienna|mexico|israel|tel aviv|americas|latam|emea|na only|us only|us\/canada|latin america)\b/i;

const INDIA_CITIES_PATTERN =
  /\b(india|bharat|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|new delhi|delhi ncr|gurgaon|gurugram|noida|greater noida|chennai|kolkata|ahmedabad|jaipur|kochi|coimbatore|indore|chandigarh|trivandrum|thiruvananthapuram|nagpur|bhopal|visakhapatnam|surat|vadodara|mysore|mysuru|mangalore|bhubaneswar|karnataka|maharashtra|telangana|tamil nadu|haryana|uttar pradesh|west bengal|kerala|gujarat|rajasthan)\b/i;

/**
 * Strict India Validator:
 * Ensures a job is strictly located in India (Bangalore, Hyderabad, Pune, Mumbai, Gurgaon, Noida, etc.)
 * or is an unconstrained worldwide remote job that is open to Indian candidates.
 */
export const isStrictlyIndiaJob = (locationStr = "") => {
  const norm = String(locationStr || "").toLowerCase().trim();
  if (!norm) return false;

  // 1. Direct match for India or Indian cities/states
  if (INDIA_CITIES_PATTERN.test(norm)) {
    return true;
  }

  // 2. If it contains a foreign country / region restriction and does NOT mention India, reject it
  if (FOREIGN_RESTRICTION_PATTERN.test(norm)) {
    return false;
  }

  // 3. Truly open / global remote
  if (/^(remote|worldwide|anywhere|global|remote - global|global - remote)$/i.test(norm)) {
    return true;
  }

  return false;
};


export const matchesAnyLocationTerm = (jobLocation, terms = []) =>
  terms.some((term) => jobLocation.includes(term) || term.includes(jobLocation));

export const matchesCandidateLocation = (job, candidateLocation) => {
  if (!candidateLocation) {
    return true;
  }

  if (job?.remote) {
    return true;
  }

  const target = normalizeText(candidateLocation);
  const { localityTerms, broaderTerms } = classifyLocationTokens(candidateLocation);
  const jobLocation = getExternalJobLocationText(job);

  if (!jobLocation) {
    return false;
  }

  if (jobLocation.includes(target) || target.includes(jobLocation)) {
    return true;
  }

  if (matchesAnyLocationTerm(jobLocation, localityTerms)) {
    return true;
  }

  return !localityTerms.length && matchesAnyLocationTerm(jobLocation, broaderTerms);
};

export const getCandidatePreferredLocation = (candidate) =>
  candidate?.location?.trim() || "";
