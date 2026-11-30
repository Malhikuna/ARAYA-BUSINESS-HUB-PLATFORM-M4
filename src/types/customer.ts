export type CustomerSource = "Input partner" | "Permintaan M5" | "Checkout M5" | "Input admin";

export type CustomerPartnerRole = "PARTNER_PRODUCT" | "PARTNER_SERVICE";

export interface Customer {
  id: string;
  name: string;
  initials: string;
  avatarBg: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  source?: CustomerSource;
  partnerRole?: CustomerPartnerRole;
  isNew?: boolean;
  createdAt?: string;
}

export interface CustomerForm {
  name: string;
  phone: string;
  email: string;
  address: string;
}

export interface FormErrors {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
}
