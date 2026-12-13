export type CustomerSource = "Input partner" | "Akun customer" | "Permintaan jasa" | "Checkout katalog" | "Input admin";

export type CustomerPartnerRole = "PARTNER_PRODUCT" | "PARTNER_SERVICE";

export interface Customer {
  id: string;
  partnerId?: string;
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
  partnerId?: string;
  name: string;
  phone: string;
  email: string;
  address: string;
}

export interface FormErrors {
  partnerId?: string;
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
}
