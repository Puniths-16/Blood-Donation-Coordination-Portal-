import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  GENDERS,
  isFutureDateOnly,
  isValidDateOnlyString,
  type BloodComponent,
  type BloodGroup,
  type Gender,
} from './services/domainRules.ts';

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  fieldErrors?: Record<string, string>;
  error?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[+]?[\d\s\-()]{8,20}$/;

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export interface RegisterInput {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  address: string;
  password: string;
}

export function validateRegisterInput(body: Record<string, unknown>): ValidationResult<RegisterInput> {
  const fullName = cleanString(body.fullName);
  const email = cleanString(body.email).toLowerCase();
  const phone = cleanString(body.phone);
  const location = cleanString(body.location);
  const address = cleanString(body.address);
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  const fieldErrors: Record<string, string> = {};

  if (fullName.length < 2 || fullName.length > 100) {
    fieldErrors.fullName = 'Please enter your full name (2–100 characters).';
  }
  if (!EMAIL_REGEX.test(email) || email.length > 120) {
    fieldErrors.email = 'Please enter a valid email address.';
  }
  if (!PHONE_REGEX.test(phone)) {
    fieldErrors.phone = 'Please enter a valid mobile number (8–20 digits/characters).';
  }
  if (location.length < 2 || location.length > 100) {
    fieldErrors.location = 'Please enter your city or area (2–100 characters).';
  }
  if (address.length < 5 || address.length > 250) {
    fieldErrors.address = 'Please enter your residential address (5–250 characters).';
  }
  if (password.length < 8 || password.length > 128) {
    fieldErrors.password = 'Password must be at least 8 characters long.';
  } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    fieldErrors.password = 'Password must include at least one letter and one number.';
  }
  if (confirmPassword !== password) {
    fieldErrors.confirmPassword = 'Passwords do not match.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      error: 'Please review the highlighted fields before continuing.',
    };
  }

  return {
    ok: true,
    data: { fullName, email, phone, location, address, password },
  };
}

export interface LoginInput {
  email: string;
  password: string;
}

export function validateLoginInput(body: Record<string, unknown>): ValidationResult<LoginInput> {
  const email = cleanString(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  const fieldErrors: Record<string, string> = {};

  if (!EMAIL_REGEX.test(email)) {
    fieldErrors.email = 'Please enter a valid email address.';
  }
  if (!password) {
    fieldErrors.password = 'Please enter your password.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      error: 'Please enter both your email address and password.',
    };
  }

  return { ok: true, data: { email, password } };
}

export interface ProfileUpdateInput {
  fullName: string;
  phone: string;
  location: string;
  address: string;
}

export function validateProfileUpdateInput(
  body: Record<string, unknown>,
): ValidationResult<ProfileUpdateInput> {
  const fullName = cleanString(body.fullName);
  const phone = cleanString(body.phone);
  const location = cleanString(body.location);
  const address = cleanString(body.address);

  const fieldErrors: Record<string, string> = {};

  if (fullName.length < 2 || fullName.length > 100) {
    fieldErrors.fullName = 'Full name must be between 2 and 100 characters.';
  }
  if (!PHONE_REGEX.test(phone)) {
    fieldErrors.phone = 'Please enter a valid mobile number (8–20 digits/characters).';
  }
  if (location.length < 2 || location.length > 100) {
    fieldErrors.location = 'Location / area must be between 2 and 100 characters.';
  }
  if (address.length < 5 || address.length > 250) {
    fieldErrors.address = 'Address must be between 5 and 250 characters.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      error: 'Please correct the highlighted profile fields.',
    };
  }

  return { ok: true, data: { fullName, phone, location, address } };
}

export interface PasswordChangeInput {
  currentPassword: string;
  newPassword: string;
}

export function validatePasswordChangeInput(
  body: Record<string, unknown>,
): ValidationResult<PasswordChangeInput> {
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  const fieldErrors: Record<string, string> = {};

  if (!currentPassword) {
    fieldErrors.currentPassword = 'Enter your current password.';
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    fieldErrors.newPassword = 'New password must be at least 8 characters long.';
  } else if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
    fieldErrors.newPassword = 'New password must include at least one letter and one number.';
  }
  if (confirmPassword !== newPassword) {
    fieldErrors.confirmPassword = 'New passwords do not match.';
  }
  if (currentPassword && newPassword && currentPassword === newPassword) {
    fieldErrors.newPassword = 'New password must be different from your current password.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      error: 'Please review the password fields and try again.',
    };
  }

  return { ok: true, data: { currentPassword, newPassword } };
}

/* ---------------- Increment 2 Validation Rules ---------------- */

export interface DonorRegisterInput {
  age: number;
  gender: Gender;
  bloodGroup: BloodGroup;
  location: string;
  address: string;
  contactNumber: string;
  lastDonationDate: string | null;
  availability: 'available' | 'unavailable';
  bloodTestDate: string;
  additionalInfo: string | null;
}

export function validateDonorRegisterInput(
  body: Record<string, unknown>,
): ValidationResult<DonorRegisterInput> {
  const age = Number(body.age);
  const gender = cleanString(body.gender) as Gender;
  const bloodGroup = cleanString(body.bloodGroup) as BloodGroup;
  const location = cleanString(body.location);
  const address = cleanString(body.address);
  const contactNumber = cleanString(body.contactNumber);
  const lastDonationDateRaw = cleanString(body.lastDonationDate);
  const availability = cleanString(body.availability) as 'available' | 'unavailable';
  const bloodTestDate = cleanString(body.bloodTestDate);
  const additionalInfoRaw = cleanString(body.additionalInfo);

  const fieldErrors: Record<string, string> = {};

  if (!Number.isInteger(age) || age < 18 || age > 85) {
    fieldErrors.age = 'Please enter a valid age between 18 and 85.';
  }
  if (!GENDERS.includes(gender)) {
    fieldErrors.gender = 'Please select a gender option.';
  }
  if (!BLOOD_GROUPS.includes(bloodGroup)) {
    fieldErrors.bloodGroup = 'Please select a valid blood group.';
  }
  if (location.length < 2 || location.length > 100) {
    fieldErrors.location = 'Please enter your current city or area (2–100 characters).';
  }
  if (address.length < 5 || address.length > 250) {
    fieldErrors.address = 'Please enter your residential address or area (5–250 characters).';
  }
  if (!PHONE_REGEX.test(contactNumber)) {
    fieldErrors.contactNumber = 'Please enter a valid contact number.';
  }
  if (lastDonationDateRaw) {
    if (!isValidDateOnlyString(lastDonationDateRaw)) {
      fieldErrors.lastDonationDate = 'Please enter a valid last donation date.';
    } else if (isFutureDateOnly(lastDonationDateRaw)) {
      fieldErrors.lastDonationDate = 'Last donation date cannot be in the future.';
    }
  }
  if (availability !== 'available' && availability !== 'unavailable') {
    fieldErrors.availability = 'Please select your current availability status.';
  }
  if (!bloodTestDate || !isValidDateOnlyString(bloodTestDate)) {
    fieldErrors.bloodTestDate = 'Please enter the blood test date printed on your report.';
  } else if (isFutureDateOnly(bloodTestDate)) {
    fieldErrors.bloodTestDate = 'Blood test date cannot be in the future.';
  }
  if (additionalInfoRaw.length > 500) {
    fieldErrors.additionalInfo = 'Additional information must be 500 characters or fewer.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      error: 'Please review the highlighted donor registration fields.',
    };
  }

  return {
    ok: true,
    data: {
      age,
      gender,
      bloodGroup,
      location,
      address,
      contactNumber,
      lastDonationDate: lastDonationDateRaw || null,
      availability,
      bloodTestDate,
      additionalInfo: additionalInfoRaw || null,
    },
  };
}

export interface DonorUpdateInput {
  age: number;
  gender: Gender;
  bloodGroup: BloodGroup;
  location: string;
  address: string;
  contactNumber: string;
  lastDonationDate: string | null;
  availability: 'available' | 'unavailable';
  donorProfileStatus: 'active' | 'inactive';
  additionalInfo: string | null;
}

export function validateDonorUpdateInput(
  body: Record<string, unknown>,
): ValidationResult<DonorUpdateInput> {
  const age = Number(body.age);
  const gender = cleanString(body.gender) as Gender;
  const bloodGroup = cleanString(body.bloodGroup) as BloodGroup;
  const location = cleanString(body.location);
  const address = cleanString(body.address);
  const contactNumber = cleanString(body.contactNumber);
  const lastDonationDateRaw = cleanString(body.lastDonationDate);
  const availability = cleanString(body.availability) as 'available' | 'unavailable';
  const donorProfileStatus = cleanString(body.donorProfileStatus) as 'active' | 'inactive';
  const additionalInfoRaw = cleanString(body.additionalInfo);

  const fieldErrors: Record<string, string> = {};

  if (!Number.isInteger(age) || age < 18 || age > 85) {
    fieldErrors.age = 'Please enter a valid age between 18 and 85.';
  }
  if (!GENDERS.includes(gender)) {
    fieldErrors.gender = 'Please select a gender option.';
  }
  if (!BLOOD_GROUPS.includes(bloodGroup)) {
    fieldErrors.bloodGroup = 'Please select a valid blood group.';
  }
  if (location.length < 2 || location.length > 100) {
    fieldErrors.location = 'Please enter your current location (2–100 characters).';
  }
  if (address.length < 5 || address.length > 250) {
    fieldErrors.address = 'Please enter your address or area (5–250 characters).';
  }
  if (!PHONE_REGEX.test(contactNumber)) {
    fieldErrors.contactNumber = 'Please enter a valid contact number.';
  }
  if (lastDonationDateRaw) {
    if (!isValidDateOnlyString(lastDonationDateRaw)) {
      fieldErrors.lastDonationDate = 'Please enter a valid last donation date.';
    } else if (isFutureDateOnly(lastDonationDateRaw)) {
      fieldErrors.lastDonationDate = 'Last donation date cannot be in the future.';
    }
  }
  if (availability !== 'available' && availability !== 'unavailable') {
    fieldErrors.availability = 'Invalid availability status.';
  }
  if (donorProfileStatus !== 'active' && donorProfileStatus !== 'inactive') {
    fieldErrors.donorProfileStatus = 'Invalid donor profile status.';
  }
  if (additionalInfoRaw.length > 500) {
    fieldErrors.additionalInfo = 'Additional information must be 500 characters or fewer.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      error: 'Please correct the highlighted donor profile fields.',
    };
  }

  return {
    ok: true,
    data: {
      age,
      gender,
      bloodGroup,
      location,
      address,
      contactNumber,
      lastDonationDate: lastDonationDateRaw || null,
      availability,
      donorProfileStatus,
      additionalInfo: additionalInfoRaw || null,
    },
  };
}

export interface BloodRequestInput {
  patientReference: string;
  bloodGroup: BloodGroup;
  bloodComponent: BloodComponent;
  unitsRequired: number;
  hospitalId: string | null;
  hospitalName: string;
  hospitalLocation: string;
  isUnlistedHospital: boolean;
  hospitalContact: string | null;
  requiredDate: string;
  location: string;
  contactNumber: string;
  additionalInfo: string | null;
}

export function validateBloodRequestInput(
  body: Record<string, unknown>,
): ValidationResult<BloodRequestInput> {
  const patientReference = cleanString(body.patientReference);
  const bloodGroup = cleanString(body.bloodGroup) as BloodGroup;
  const bloodComponent = (cleanString(body.bloodComponent) || 'Whole Blood') as BloodComponent;
  const unitsRequired = Number(body.unitsRequired);
  const hospitalIdRaw = cleanString(body.hospitalId);
  const hospitalName = cleanString(body.hospitalName);
  const hospitalLocation = cleanString(body.hospitalLocation);
  const isUnlistedHospital = Boolean(body.isUnlistedHospital) || !hospitalIdRaw;
  const hospitalContactRaw = cleanString(body.hospitalContact);
  const requiredDate = cleanString(body.requiredDate);
  const location = cleanString(body.location);
  const contactNumber = cleanString(body.contactNumber);
  const additionalInfoRaw = cleanString(body.additionalInfo);

  const fieldErrors: Record<string, string> = {};

  if (patientReference.length < 2 || patientReference.length > 120) {
    fieldErrors.patientReference = 'Enter patient name or hospital reference ID (2–120 characters).';
  }
  if (!BLOOD_GROUPS.includes(bloodGroup)) {
    fieldErrors.bloodGroup = 'Select a required blood group.';
  }
  if (!BLOOD_COMPONENTS.includes(bloodComponent)) {
    fieldErrors.bloodComponent = 'Select a valid blood component.';
  }
  if (!Number.isInteger(unitsRequired) || unitsRequired < 1 || unitsRequired > 10) {
    fieldErrors.unitsRequired = 'Units required must be a whole number between 1 and 10.';
  }
  if (hospitalName.length < 2 || hospitalName.length > 150) {
    fieldErrors.hospitalName = 'Hospital name is compulsory (2–150 characters).';
  }
  if (hospitalLocation.length < 2 || hospitalLocation.length > 150) {
    fieldErrors.hospitalLocation = 'Enter the hospital location / area.';
  }
  if (hospitalContactRaw && !PHONE_REGEX.test(hospitalContactRaw)) {
    fieldErrors.hospitalContact = 'Enter a valid hospital contact number (or leave blank).';
  }
  if (!requiredDate || !isValidDateOnlyString(requiredDate)) {
    fieldErrors.requiredDate = 'Select a valid required date.';
  }
  if (location.length < 2 || location.length > 120) {
    fieldErrors.location = 'Enter the city or area for donor coordination.';
  }
  if (!PHONE_REGEX.test(contactNumber)) {
    fieldErrors.contactNumber = 'Enter a valid requester contact number.';
  }
  if (additionalInfoRaw.length > 600) {
    fieldErrors.additionalInfo = 'Additional information must be 600 characters or fewer.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      error: 'Please review the highlighted blood request fields.',
    };
  }

  return {
    ok: true,
    data: {
      patientReference,
      bloodGroup,
      bloodComponent,
      unitsRequired,
      hospitalId: hospitalIdRaw || null,
      hospitalName,
      hospitalLocation,
      isUnlistedHospital,
      hospitalContact: hospitalContactRaw || null,
      requiredDate,
      location,
      contactNumber,
      additionalInfo: additionalInfoRaw || null,
    },
  };
}

/* ---------------- Increment 3 Validation Rules ---------------- */

export interface HospitalRegisterInput {
  hospitalName: string;
  registrationNumber: string;
  representativeName: string;
  email: string;
  phone: string;
  city: string;
  location: string;
  address: string;
  password: string;
}

export function validateHospitalRegisterInput(
  body: Record<string, unknown>,
): ValidationResult<HospitalRegisterInput> {
  const hospitalName = cleanString(body.hospitalName);
  const registrationNumber = cleanString(body.registrationNumber);
  const representativeName = cleanString(body.representativeName);
  const email = cleanString(body.email).toLowerCase();
  const phone = cleanString(body.phone);
  const city = cleanString(body.city);
  const location = cleanString(body.location);
  const address = cleanString(body.address);
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  const fieldErrors: Record<string, string> = {};

  if (hospitalName.length < 3 || hospitalName.length > 150) {
    fieldErrors.hospitalName = 'Hospital name must be between 3 and 150 characters.';
  }
  if (registrationNumber.length < 3 || registrationNumber.length > 80) {
    fieldErrors.registrationNumber =
      'Enter an official hospital registration / license number (3–80 characters).';
  }
  if (representativeName.length < 2 || representativeName.length > 100) {
    fieldErrors.representativeName =
      'Enter the authorized hospital representative or blood bank coordinator name.';
  }
  if (!EMAIL_REGEX.test(email)) {
    fieldErrors.email = 'Enter a valid official hospital email address.';
  }
  if (!PHONE_REGEX.test(phone)) {
    fieldErrors.phone = 'Enter a valid hospital phone number.';
  }
  if (city.length < 2 || city.length > 100) {
    fieldErrors.city = 'Enter the city where the hospital operates.';
  }
  if (location.length < 2 || location.length > 120) {
    fieldErrors.location = 'Enter the locality or area of the hospital.';
  }
  if (address.length < 6 || address.length > 250) {
    fieldErrors.address = 'Enter the complete hospital street address (6–250 characters).';
  }
  if (password.length < 8 || password.length > 128) {
    fieldErrors.password = 'Password must be at least 8 characters long.';
  } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    fieldErrors.password = 'Password must include at least one letter and one number.';
  }
  if (confirmPassword !== password) {
    fieldErrors.confirmPassword = 'Passwords do not match.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      fieldErrors,
      error: 'Please review the highlighted hospital registration fields.',
    };
  }

  return {
    ok: true,
    data: {
      hospitalName,
      registrationNumber,
      representativeName,
      email,
      phone,
      city,
      location,
      address,
      password,
    },
  };
}

