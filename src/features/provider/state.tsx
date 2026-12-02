import { notConnected, useBackendRead } from "@/features/backend/connection";
import { useSession } from "@/features/access/session";
import {
  createContext,
  useContext,
  useState,
  type PropsWithChildren,
} from "react";
export type Listing = {
  id: string;
  name: string;
  type: string;
  area: string;
  address: string;
  description: string;
  coverUri?: string;
  inclusions: string[];
  noSmoking: boolean;
  quiet: string;
  rent: string;
  deposit: string;
  lease: string;
  moveIn: string;
  availableFrom: string;
  availableUntil: string;
  negotiable: string[];
  minRent: string;
  minDeposit: string;
  minLease: string;
  maxLease: string;
  moveUntil: string;
  weights: string[];
};
export type ProviderNegotiation = { id: string; listingId: string; roomName: string; status: string; finished: boolean; offer?: string; history: string[] };
export type ProviderBooking = { id: string; listingId: string; roomName: string; renter: string; rent: string; deposit: string; lease: string; moveIn: string; inclusions: string };
export const providerService = {
  listListings: notConnected<[], Listing[]>("Listings"),
  saveListing: notConnected<[Listing], Listing>("Listing save"),
  listNegotiations: notConnected<[], ProviderNegotiation[]>("Negotiations"),
  listBookings: notConnected<[], ProviderBooking[]>("Bookings"),
};
const blankListing = (): Listing => ({
  id: "", name: "", type: "", area: "", address: "", description: "",
  inclusions: [], noSmoking: false, quiet: "", rent: "", deposit: "", lease: "",
  moveIn: "", availableFrom: "", availableUntil: "", negotiable: [], minRent: "",
  minDeposit: "", minLease: "", maxLease: "", moveUntil: "", weights: ["25", "25", "25", "25"],
});
type Store = {
  listings: Listing[];
  loading: boolean;
  error: string;
  reload: () => void;
  draft: Listing;
  update: (changes: Partial<Listing>) => void;
  start: (draft?: Listing) => void;
  save: () => Promise<string>;
  reset: () => void;
};
const Context = createContext<Store | null>(null);
export function ProviderStore({ children }: PropsWithChildren) {
  const { user } = useSession();
  const result = useBackendRead(providerService.listListings, user?.role === "provider");
  const [draft, setDraft] = useState(blankListing);
  return (
    <Context.Provider value={{
      listings: result.data ?? [], loading: result.loading, error: result.error, reload: result.reload, draft,
      update: (changes) => setDraft(previous => ({ ...previous, ...changes })),
      start: (listing) => setDraft(listing ?? blankListing()),
      save: async () => {
        const saved = await providerService.saveListing(draft);
        result.setData(previous => [...(previous ?? []).filter(item => item.id !== saved.id), saved]);
        setDraft(saved);
        return saved.id;
      },
      reset: () => { result.setData(undefined); setDraft(blankListing()); result.reload(); },
    }}>
      {children}
    </Context.Provider>
  );
}
export function useProvider() {
  const c = useContext(Context);
  if (!c) throw new Error("ProviderStore missing");
  return c;
}
