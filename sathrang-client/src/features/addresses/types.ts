/** A saved address, as `GET /me/addresses` returns it. */
export type Address = {
  id: string;
  label: string | null;
  fullName: string;
  phone: string | null;
  line1: string;
  line2: string | null;
  city: string;
  region: string | null;
  postalCode: string;
  country: string;
  isDefaultShipping: boolean;
  isDefaultBilling: boolean;
};

/**
 * An address typed at checkout (`POST /checkout`). A field that was left blank is
 * missing, never an empty string. It has no label and no default flags: the API
 * refuses unknown fields.
 */
export type OrderAddress = {
  fullName: string;
  line1: string;
  city: string;
  postalCode: string;
  /** Two letters. The API stores it in capitals. */
  country: string;
  phone?: string;
  line2?: string;
  region?: string;
};

/** The body of `POST /me/addresses`. */
export type AddressInput = OrderAddress & {
  label?: string;
  isDefaultShipping?: boolean;
  isDefaultBilling?: boolean;
};
