import { notConnected } from "@/features/backend/connection";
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
  available: string;
  type: string;
  photoUrl?: string;
  lease?: string;
  rules?: string[];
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
  timeLimit: string;
};
export type Outcome = "no-matches" | "no-agreement" | "validation-failed" | "booking-conflict";
export type Terms = { rent: number; deposit: number; leaseMonths: number; moveIn: string; inclusions: string[] };
export type Negotiation = {
  id: string;
  room: Room;
  status: "active" | "agreed" | "confirmed" | Exclude<Outcome, "no-matches">;
  offers: { id: string; title: string; terms: Terms }[];
  terms?: Terms;
};
export type Booking = { id: string; room: Room; terms: Terms; lastOccupiedDay?: string };
export const renterService = {
  match: notConnected<[Requirements], Room[]>("Matching"),
  start: notConnected<[string, Requirements], Negotiation>("Negotiation"),
  respond: notConnected<[string, Terms], Negotiation>("Negotiation response"),
  listNegotiations: notConnected<[], Negotiation[]>("Negotiations"),
  listBookings: notConnected<[], Booking[]>("Bookings"),
  confirm: notConnected<[string], { booking: Booking } | { outcome: "validation-failed" | "booking-conflict" }>("Booking confirmation"),
};
const initialRequirements: Requirements = {
  area: "", type: "", min: "", max: "", date: "", months: "", amenities: [],
  rentLimit: "", depositLimit: "", minLease: "", maxLease: "", moveWindow: "", timeLimit: "",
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
