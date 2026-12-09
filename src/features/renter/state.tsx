import { apiRequest } from "@/features/backend/api";
import { ALL_DAPITAN_BARANGAYS } from "@/constants/dapitan";
import {
  createContext,
  useContext,
  useState,
  type PropsWithChildren,
} from "react";
export type Room = {
  id: string;
  name: string;
  rent: number;
  deposit: number;
  area: string;
  amenities: string[];
  available?: string;
  type: string;
  leaseMonths?: number;
  propertyName?: string;
  address?: string;
  estimatedMoveOutDate?: string;
  suitabilityScore?: number;
  photoUrl?: string;
  lease?: string;
  rules?: string[];
  quietHoursStart?: string;
  additionalHouseRules?: string;
};
export type Requirements = {
  area: string;
  type: string;
  min: string;
  max: string;
  date: string;
  months: string;
  amenities: string[];
  rentLimit: string;
  depositLimit: string;
  priorities: Record<string, number>;
  minLease: string;
  maxLease: string;
  moveWindow: string;
};
export type Outcome = "no-matches" | "no-agreement" | "validation-failed" | "booking-conflict";
export type Terms = {
  rent: number;
  deposit: number;
  leaseMonths: number;
  moveIn?: string;
  inclusions?: string[];
};
export type NegotiationStatus =
  | "active"
  | "pending"
  | "countered"
  | "agreed"
  | "confirmed"
  | "cancelled"
  | Exclude<Outcome, "no-matches">;
export type NegotiationOffer = {
  id: string;
  title: string;
  roundNumber: number;
  offeredBy: "renter" | "provider";
  decision:
    | "pending"
    | "accepted"
    | "countered"
    | "rejected"
    | "counteroffer";
  terms: Terms;
};
export type Negotiation = {
  id: string;
  room: Room;
  status: NegotiationStatus;
  roundNumber: number;
  message: string;
  issues: string[];
  offers: NegotiationOffer[];
  counteroffer?: Terms;
  terms?: Terms;
};
export type NegotiationProposal = {
  rent: number;
  deposit: number;
  leaseMonths: number;
};
export type NegotiationTurn = {
  status: NegotiationStatus;
  roundNumber: number;
  message: string;
  issues: string[];
  providerCounteroffer?: Terms;
  agreedTerms?: Terms;
};
export type Booking = {
  id: string;
  room: Room;
  terms: Terms;
  moveOutDate?: string;
  status: BookingStatus;
};
export type BookingStatus =
  | "pending"
  | "confirmed"
  | "rejected"
  | "cancelled"
  | "completed";
type MatchmakingRoom = {
  room_id: string;
  room_name: string;
  room_type: string;
  property_name: string;
  area: string;
  address: string;
  requested_move_in_date: string;
  estimated_move_out_date: string;
  monthly_rent: number;
  deposit_amount: number;
  lease_months: number;
  inclusions: { wifi: boolean; water: boolean; electricity: boolean };
  suitability_score: number;
  photo_url: string | null;
  house_rules?: string[] | null;
  quiet_hours_start?: string | null;
  additional_house_rules?: string | null;
};
type MatchmakingResponse = {
  success: boolean;
  eligible_rooms: MatchmakingRoom[];
  message: string;
};

type BackendNegotiationTerms = {
  monthly_rent: number;
  deposit: number;
  lease_months: number;
};
type BackendNegotiationResponse = {
  success: boolean;
  negotiation_id?: string;
  status: string;
  message: string;
  round_number: number;
  issues?: string[];
  provider_counteroffer?: BackendNegotiationTerms;
  agreed_terms?: BackendNegotiationTerms;
};
type BackendRoomDetails = {
  room_id: string;
  room_name: string;
  room_type: string;
  monthly_rent: number;
  deposit_amount: number;
  lease_months: number;
  area: string;
  property_name: string;
  address: string;
  inclusions: { wifi: boolean; water: boolean; electricity: boolean };
};
type BackendStoredNegotiation = {
  negotiation_id: string;
  status: string;
  round_number: number;
  room: BackendRoomDetails;
  offers: {
    offer_id: string;
    offered_by: string;
    offered_rent: number;
    offered_deposit: number;
    offered_lease_months: number;
    round_number: number;
    decision: string;
  }[];
  agreed_terms?: BackendNegotiationTerms | null;
};
type BackendNegotiationListResponse = {
  success: boolean;
  message: string;
  negotiations: BackendStoredNegotiation[];
};
type BackendStoredBooking = {
  booking_id: string;
  negotiation_id: string | null;
  move_in_date: string;
  move_out_date: string | null;
  agreed_rent: number;
  agreed_deposit: number;
  agreed_lease_months: number;
  status: string;
  room: BackendRoomDetails;
};
type BackendBookingListResponse = {
  success: boolean;
  message: string;
  bookings: BackendStoredBooking[];
};
type BackendBookingResponse = {
  success: boolean;
  message: string;
  booking: {
    booking_id: string;
    negotiation_id: string;
    room_id: string;
    move_in_date: string;
    move_out_date: string;
    agreed_rent: number;
    agreed_deposit: number;
    agreed_lease_months: number;
    status: string;
  };
};

function mapNegotiationStatus(status: string): NegotiationStatus {
  if (status === "agreed" || status === "countered") return status;
  if (status === "no_agreement") return "no-agreement";
  throw new Error(`Unsupported negotiation status: ${status}`);
}

function mapNegotiationTerms(
  terms?: BackendNegotiationTerms | null,
): Terms | undefined {
  if (!terms) return undefined;
  return {
    rent: terms.monthly_rent,
    deposit: terms.deposit,
    leaseMonths: terms.lease_months,
  };
}

function mapStoredNegotiationStatus(status: string): NegotiationStatus {
  switch (status) {
    case "pending":
      return "pending";
    case "in_progress":
      return "active";
    case "agreed":
      return "agreed";
    case "no_agreement":
      return "no-agreement";
    case "cancelled":
      return "cancelled";
    default:
      throw new Error(`Unsupported stored negotiation status: ${status}`);
  }
}

function mapStoredOfferDecision(decision: string): NegotiationOffer["decision"] {
  switch (decision) {
    case "pending":
    case "accepted":
    case "countered":
    case "rejected":
      return decision;
    default:
      throw new Error(`Unsupported stored offer decision: ${decision}`);
  }
}

function mapBookingStatus(status: string): BookingStatus {
  switch (status) {
    case "pending":
    case "confirmed":
    case "rejected":
    case "cancelled":
    case "completed":
      return status;
    default:
      throw new Error(`Unsupported booking status: ${status}`);
  }
}

function mapBackendRoom(room: BackendRoomDetails): Room {
  return {
    id: room.room_id,
    name: room.room_name,
    rent: room.monthly_rent,
    deposit: room.deposit_amount,
    area: room.area,
    amenities: [
      room.inclusions.wifi ? "Wi-Fi" : null,
      room.inclusions.water ? "Water" : null,
      room.inclusions.electricity ? "Electricity" : null,
    ].filter((amenity): amenity is string => amenity !== null),
    type: room.room_type,
    leaseMonths: room.lease_months,
    lease: `${room.lease_months} months`,
    propertyName: room.property_name,
    address: room.address,
  };
}

function mapStoredNegotiation(
  record: BackendStoredNegotiation,
): Negotiation {
  const { room } = record;
  const offers = record.offers.map((offer) => {
    let offeredBy: NegotiationOffer["offeredBy"];
    if (offer.offered_by === "renter_agent") offeredBy = "renter";
    else if (offer.offered_by === "provider_agent") offeredBy = "provider";
    else throw new Error(`Unsupported offer agent: ${offer.offered_by}`);

    return {
      id: offer.offer_id,
      title: offeredBy === "renter" ? "Renter's offer" : "Provider offer",
      roundNumber: offer.round_number,
      offeredBy,
      decision: mapStoredOfferDecision(offer.decision),
      terms: {
        rent: offer.offered_rent,
        deposit: offer.offered_deposit,
        leaseMonths: offer.offered_lease_months,
      },
    };
  });
  const lastOffer = offers[offers.length - 1];
  const counterofferNotStored =
    record.status === "pending" &&
    lastOffer?.offeredBy === "renter" &&
    lastOffer.decision === "countered" &&
    !offers.some((offer) => offer.offeredBy === "provider");
  const status = counterofferNotStored
    ? "countered"
    : mapStoredNegotiationStatus(record.status);

  return {
    id: record.negotiation_id,
    status,
    roundNumber: record.round_number,
    message: counterofferNotStored
      ? "The provider's counteroffer terms were not saved and cannot be restored."
      : "",
    issues: [],
    room: mapBackendRoom(room),
    offers,
    terms: mapNegotiationTerms(record.agreed_terms),
  };
}

function mapStoredBooking(record: BackendStoredBooking): Booking {
  return {
    id: record.booking_id,
    room: mapBackendRoom(record.room),
    terms: {
      rent: record.agreed_rent,
      deposit: record.agreed_deposit,
      leaseMonths: record.agreed_lease_months,
      moveIn: record.move_in_date,
    },
    moveOutDate: record.move_out_date ?? undefined,
    status: mapBookingStatus(record.status),
  };
}

async function requestNegotiationTurn(
  endpoint: string,
  values: Record<string, string>,
): Promise<{
  negotiationId?: string;
  turn: NegotiationTurn;
}> {
  const query = Object.entries(values)
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
    )
    .join("&");
  const result = await apiRequest<BackendNegotiationResponse>(
    `${endpoint}?${query}`,
    { method: "POST" },
  );
  if (!result.success) {
    throw new Error(result.message || "The negotiation request failed.");
  }

  const status = mapNegotiationStatus(result.status);
  const turn: NegotiationTurn = {
    status,
    roundNumber: result.round_number,
    message: result.message,
    issues: result.issues ?? [],
    providerCounteroffer: mapNegotiationTerms(result.provider_counteroffer),
    agreedTerms: mapNegotiationTerms(result.agreed_terms),
  };
  if (status === "countered" && !turn.providerCounteroffer) {
    throw new Error("The backend did not return the provider's counteroffer.");
  }
  if (status === "agreed" && !turn.agreedTerms) {
    throw new Error("The backend did not return the agreed rental terms.");
  }

  return { negotiationId: result.negotiation_id, turn };
}

function renterOfferDecision(
  status: NegotiationStatus,
): NegotiationOffer["decision"] {
  if (status === "agreed") return "accepted";
  if (status === "countered") return "countered";
  if (status === "no-agreement") return "rejected";
  throw new Error(`Unexpected result for a renter offer: ${status}`);
}

export const renterService = {
  savePreferences: async (requirements: Requirements): Promise<void> => {
    const result = await apiRequest<{ success: boolean; message: string }>(
      "/api/agents/renter/preferences",
      {
        method: "POST",
        body: {
          area: requirements.area.trim(),
          type: requirements.type.trim() || null,
          min: requirements.min,
          max: requirements.max,
          depositLimit: requirements.depositLimit,
          months: requirements.months,
          minLease: requirements.minLease,
          maxLease: requirements.maxLease,
          date: requirements.date,
          moveWindow: requirements.moveWindow,
          amenities: requirements.amenities,
          priorities: requirements.priorities,
        },
      },
    );
    if (!result.success) throw new Error(result.message);
  },
  match: async (renterId: string): Promise<Room[]> => {
    const result = await apiRequest<MatchmakingResponse>(
      `/api/agents/matchmaking/${encodeURIComponent(renterId)}`,
    );
    if (!result.success) throw new Error(result.message);
    return result.eligible_rooms.map((room) => ({
      id: room.room_id,
      name: room.room_name,
      rent: room.monthly_rent,
      deposit: room.deposit_amount,
      area: room.area,
      amenities: [
        room.inclusions.wifi ? "Wi-Fi" : null,
        room.inclusions.water ? "Water" : null,
        room.inclusions.electricity ? "Electricity" : null,
      ].filter((amenity): amenity is string => amenity !== null),
      available: room.requested_move_in_date,
      type: room.room_type,
      propertyName: room.property_name,
      address: room.address,
      estimatedMoveOutDate: room.estimated_move_out_date,
      suitabilityScore: room.suitability_score,
      photoUrl: room.photo_url ?? undefined,
      leaseMonths: room.lease_months,
      lease: `${room.lease_months} months`,
      rules: room.house_rules ?? [],
      quietHoursStart: room.quiet_hours_start ?? undefined,
      additionalHouseRules: room.additional_house_rules ?? undefined,
    }));
  },
  start: async (
    roomId: string,
    renterId: string,
    proposal: NegotiationProposal,
    room: Room,
  ): Promise<Negotiation> => {
    const { negotiationId, turn } = await requestNegotiationTurn(
      "/api/agents/negotiation/start",
      {
        room_id: roomId,
        renter_id: renterId,
        proposed_rent: String(proposal.rent),
        proposed_deposit: String(proposal.deposit),
        proposed_lease_months: String(proposal.leaseMonths),
      },
    );
    if (!negotiationId) {
      throw new Error("The backend did not return a negotiation ID.");
    }

    const offers: NegotiationOffer[] = [{
      id: `${negotiationId}-renter-${turn.roundNumber}`,
      title: "Renter's initial offer",
      roundNumber: turn.roundNumber,
      offeredBy: "renter",
      decision: renterOfferDecision(turn.status),
      terms: proposal,
    }];
    if (turn.providerCounteroffer) {
      offers.push({
        id: `${negotiationId}-provider-${turn.roundNumber}`,
        title: "Provider counteroffer",
        roundNumber: turn.roundNumber,
        offeredBy: "provider",
        decision: "counteroffer",
        terms: turn.providerCounteroffer,
      });
    }

    return {
      id: negotiationId,
      room,
      status: turn.status,
      roundNumber: turn.roundNumber,
      message: turn.message,
      issues: turn.issues,
      offers,
      counteroffer: turn.providerCounteroffer,
      terms: turn.agreedTerms,
    };
  },
  respond: (
    negotiationId: string,
    proposal: NegotiationProposal,
  ): Promise<{ negotiationId?: string; turn: NegotiationTurn }> =>
    requestNegotiationTurn(
      `/api/agents/negotiation/${encodeURIComponent(negotiationId)}/respond`,
      {
        proposed_rent: String(proposal.rent),
        proposed_deposit: String(proposal.deposit),
        proposed_lease_months: String(proposal.leaseMonths),
      },
    ),
  listNegotiations: async (): Promise<Negotiation[]> => {
    const result = await apiRequest<BackendNegotiationListResponse>(
      "/api/agents/negotiations",
    );
    if (!result.success) {
      throw new Error(result.message || "Could not load negotiations.");
    }
    return result.negotiations.map(mapStoredNegotiation);
  },
  listBookings: async (): Promise<Booking[]> => {
    const result = await apiRequest<BackendBookingListResponse>(
      "/api/agents/bookings",
    );
    if (!result.success) {
      throw new Error(result.message || "Could not load bookings.");
    }
    return result.bookings.map(mapStoredBooking);
  },
  confirm: async (
    negotiationId: string,
    room: Room,
  ): Promise<{ booking: Booking }> => {
    const result = await apiRequest<BackendBookingResponse>(
      `/api/agents/booking/${encodeURIComponent(negotiationId)}/confirm`,
      { method: "POST" },
    );
    if (!result.success) {
      throw new Error(result.message || "Booking confirmation failed.");
    }

    const booking = result.booking;
    if (booking.negotiation_id !== negotiationId) {
      throw new Error("The returned booking does not match this negotiation.");
    }
    if (booking.room_id !== room.id) {
      throw new Error("The returned booking does not match this room.");
    }
    if (booking.status !== "confirmed") {
      throw new Error("The backend did not confirm the booking.");
    }

    return {
      booking: {
        id: booking.booking_id,
        room,
        terms: {
          rent: booking.agreed_rent,
          deposit: booking.agreed_deposit,
          leaseMonths: booking.agreed_lease_months,
          moveIn: booking.move_in_date,
        },
        moveOutDate: booking.move_out_date,
        status: "confirmed",
      },
    };
  },
};
const initialRequirements: Requirements = {
  area: ALL_DAPITAN_BARANGAYS, type: "", min: "", max: "", date: "", months: "", amenities: [],
  rentLimit: "", depositLimit: "", minLease: "", maxLease: "", moveWindow: "",
  priorities: { "Monthly rent": 25, Deposit: 25, "Lease duration": 25, Inclusions: 25 },
};
type State = {
  requirements: Requirements;
  update: (changes: Partial<Requirements>) => void;
  selected: Room | null;
  select: (room: Room | null) => void;
  negotiation: Negotiation | null;
  setNegotiation: (value: Negotiation | null) => void;
  booking: Booking | null;
  setBooking: (value: Booking | null) => void;
  outcome: Outcome | null;
  setOutcome: (value: Outcome | null) => void;
  reset: () => void;
};
const Context = createContext<State | null>(null);
export function RenterProvider({ children }: PropsWithChildren) {
  const [requirements, setRequirements] = useState(initialRequirements);
  const [selected, select] = useState<Room | null>(null);
  const [negotiation, setNegotiation] = useState<Negotiation | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  return <Context.Provider value={{
    requirements, selected, select, negotiation, setNegotiation, booking, setBooking, outcome, setOutcome,
    update: (changes) => setRequirements(previous => ({ ...previous, ...changes })),
    reset: () => {
      setRequirements(initialRequirements); select(null); setNegotiation(null); setBooking(null); setOutcome(null);
    },
  }}>{children}</Context.Provider>;
}
export function useRenter() {
  const value = useContext(Context);
  if (!value) throw new Error("RenterProvider is required");
  return value;
}
export const peso = (amount: number) => `₱${amount.toLocaleString("en-PH")}`;
