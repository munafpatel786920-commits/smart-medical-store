export const COUNTRY_DIAL_CODES: Record<string, string> = {
  India: "91",
  USA: "1",
  UK: "44",
  Canada: "1",
  UAE: "971",
  "Saudi Arabia": "966",
  "South Africa": "27",
  Zambia: "260",
  Other: "",
};

const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = "";
  for (let i = 0; i < length; i++) {
    out += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return out;
}

/**
 * Generates an unambiguous activation key formatted as SM-XXXX-XXXX-XXXX.
 */
export function generateActivationKey(): string {
  return `SM-${randomChars(4)}-${randomChars(4)}-${randomChars(4)}`;
}

/**
 * Normalizes user-entered activation key for exact Firestore document lookup.
 */
export function normalizeActivationKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Normalizes a customer phone number into international WhatsApp digits (no '+' or spaces).
 */
export function normalizeWhatsAppNumber(
  rawPhone: string,
  country: string = "India"
): { digits: string; display: string; isValid: boolean } {
  const trimmed = (rawPhone || "").trim();
  const hasPlus = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  const dialCode = COUNTRY_DIAL_CODES[country] || "";

  if (!hasPlus && dialCode) {
    // Strip a single leading trunk '0' when local number is entered (e.g., 09876543210)
    if (digits.length === 11 && digits.startsWith("0")) {
      digits = digits.slice(1);
    }
    // Prepend country code for standard 10-digit local numbers
    if (digits.length === 10 && !digits.startsWith(dialCode)) {
      digits = `${dialCode}${digits}`;
    } else if (country === "UAE" && digits.length === 9 && !digits.startsWith("971")) {
      digits = `971${digits}`;
    } else if (country === "Saudi Arabia" && digits.length === 9 && !digits.startsWith("966")) {
      digits = `966${digits}`;
    }
  }

  const isValid = digits.length >= 10 && digits.length <= 15;
  return {
    digits,
    display: digits ? `+${digits}` : "",
    isValid,
  };
}

/**
 * Validates and normalizes a login ID (either a custom username/Store ID or an email).
 */
export function normalizeLoginId(rawId: string): {
  normalized: string;
  isEmail: boolean;
  authEmail: string;
  isValid: boolean;
  error?: string;
} {
  const trimmed = (rawId || "").trim();
  if (!trimmed) {
    return {
      normalized: "",
      isEmail: false,
      authEmail: "",
      isValid: false,
      error: "Login ID is required.",
    };
  }

  if (trimmed.includes("@")) {
    const email = trimmed.toLowerCase();
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    return {
      normalized: email,
      isEmail: true,
      authEmail: email,
      isValid: emailOk,
      error: emailOk ? undefined : "Please enter a valid email address.",
    };
  }

  const lower = trimmed.toLowerCase();
  if (lower.length < 3 || lower.length > 40) {
    return {
      normalized: lower,
      isEmail: false,
      authEmail: "",
      isValid: false,
      error: "Login ID must be between 3 and 40 characters.",
    };
  }

  if (!/^[a-z0-9._-]+$/.test(lower)) {
    return {
      normalized: lower,
      isEmail: false,
      authEmail: "",
      isValid: false,
      error: "Login ID can only contain letters, numbers, dot (.), underscore (_), or hyphen (-).",
    };
  }

  return {
    normalized: lower,
    isEmail: false,
    authEmail: `${lower}@smartmedical.app`,
    isValid: true,
  };
}

export function buildActivationUrl(activationKey: string, storeId: string): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "";
  const params = new URLSearchParams({
    key: activationKey,
    id: storeId,
  });
  return origin ? `${origin}/activate?${params.toString()}` : `/activate?${params.toString()}`;
}

export function buildWhatsAppActivationMessage(params: {
  storeName: string;
  ownerName?: string;
  storeId: string;
  activationKey: string;
  planName?: string;
  activationUrl: string;
}): string {
  const greeting = params.ownerName ? `Namaste ${params.ownerName},` : "Namaste,";
  const planLine = params.planName ? `\nPlan: ${params.planName}` : "";
  return [
    greeting,
    `Welcome to Smart Medical Store Software! Your account access has been approved.`,
    "",
    `Store Name: ${params.storeName}${planLine}`,
    `Store ID (Suggested Login ID): ${params.storeId}`,
    `Activation Key: ${params.activationKey}`,
    "",
    `Activate your account in 1 minute:`,
    `1. Open: ${params.activationUrl}`,
    `2. Enter your Activation Key, choose your Login ID, Password & Retype Password.`,
    `3. Click "Activate License" and login anytime with your ID & Password.`,
    "",
    `Thank you!`,
  ].join("\n");
}

export function buildWhatsAppUrl(whatsappDigits: string, message: string): string {
  const cleanDigits = whatsappDigits.replace(/\D/g, "");
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}
