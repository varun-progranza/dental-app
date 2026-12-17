/**
 * Form validation for the auth screens. Mirrors the zod schemas in the web
 * app's `pages/Auth.tsx` so both clients accept and reject the same input.
 * Each validator returns field -> message for invalid fields (empty = valid).
 */

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+()\d\s.-]{7,25}$/;

export function validateEmail(email: string): string | undefined {
  const v = email.trim();
  if (!v) return "Email is required";
  if (!EMAIL_RE.test(v)) return "Invalid email address";
  if (v.length > 255) return "Email must be less than 255 characters";
  return undefined;
}

export interface LoginInput {
  email: string;
  password: string;
}

export function validateLogin({ email, password }: LoginInput): FieldErrors<keyof LoginInput> {
  const errors: FieldErrors<keyof LoginInput> = {};
  const e = validateEmail(email);
  if (e) errors.email = e;
  if (password.length < 8) errors.password = "Password must be at least 8 characters";
  return errors;
}

export interface RequestAccessInput {
  fullName: string;
  email: string;
  clinicNameProvince: string;
  phone: string;
}

export function validateRequestAccess(input: RequestAccessInput): FieldErrors<keyof RequestAccessInput> {
  const errors: FieldErrors<keyof RequestAccessInput> = {};
  const name = input.fullName.trim();
  if (!name) errors.fullName = "Name is required";
  else if (name.length > 100) errors.fullName = "Name must be less than 100 characters";

  const e = validateEmail(input.email);
  if (e) errors.email = e;

  const clinic = input.clinicNameProvince.trim();
  if (!clinic) errors.clinicNameProvince = "Clinic name and province are required";
  else if (clinic.length > 200) errors.clinicNameProvince = "Clinic info must be less than 200 characters";

  if (!PHONE_RE.test(input.phone.trim())) errors.phone = "Enter a valid phone number";
  return errors;
}

export const hasErrors = (errors: object) => Object.keys(errors).length > 0;
