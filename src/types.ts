// API contract mirrored from the backend schemas.

export interface Listing {
  id: number;
  title: string;
  description: string | null;
  min_price: number;
  seller_info: string;
  status: "active" | "expired" | "sold";
  starts_at: string;
  ends_at: string;
  created_at: string;
}

export interface Convo {
  id: number;
  listing_id: number;
  buyer_username: string;
  created_at: string;
}

export interface Message {
  id: number;
  convo_id: number;
  sender: "buyer" | "agent";
  content: string;
  kind: "inquiry" | "offer" | "other" | null;
  delivery_status: string;
  created_at: string;
}

export interface Offer {
  id: number;
  convo_id: number;
  listing_id: number;
  buyer_username: string;
  amount: number;
  status: "pending" | "accepted" | "rejected" | "expired";
  created_at: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface InboundSmsAccepted {
  accepted: boolean;
  deduplicated: boolean;
  listing_id: number;
  queue_depth: number;
}

export interface Health {
  status: string;
}
