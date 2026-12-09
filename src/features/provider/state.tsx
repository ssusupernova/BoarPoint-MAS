import { useSession } from "@/features/access/session";
import { apiRequest, apiUpload } from "@/features/backend/api";
import { useBackendRead } from "@/features/backend/connection";
import { createDapitanAddress } from "@/constants/dapitan";
import {
  createContext,
  useContext,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";

export type Listing = {
  id: string;
  propertyId?: string;
  availabilityId?: string;
  availabilityStatus: "available" | "unavailable" | "maintenance";
  verificationStatus?: string;
  isActive: boolean;
  name: string;
  roomName: string;
  type: string;
  area: string;
  address: string;
  specificLocation: string;
  description: string;
  roomDescription: string;
  coverUri?: string;
  inclusions: string[];
  houseRules: string[];
  quietHoursStart: string;
  additionalHouseRules: string;
  rent: string;
  deposit: string;
  lease: string;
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

export type ProviderNegotiationOffer = {
  id: string;
  offeredBy: string;
  rent: number;
  deposit: number;
  leaseMonths: number;
  roundNumber: number;
  decision: string;
};

export type ProviderNegotiation = {
  id: string;
  listingId: string;
  roomName: string;
  roomType: string;
  propertyName: string;
  area: string;
  address: string;
  roomRent: number;
  roomDeposit: number;
  roomLeaseMonths: number;
  status: string;
  finished: boolean;
  renterName: string;
  renterEmail: string;
  renterPhone?: string;
  roundNumber: number;
  startedAt?: string;
  completedAt?: string;
  offers: ProviderNegotiationOffer[];
  agreedTerms?: {
    rent: number;
    deposit: number;
    leaseMonths: number;
  };
};

export type ProviderBooking = {
  id: string;
  listingId: string;
  roomName: string;
  roomType: string;
  propertyName: string;
  propertyAddress: string;
  area: string;
  renter: string;
  renterEmail: string;
  renterPhone?: string;
  status: string;
  rent: string;
  deposit: string;
  lease: string;
  moveIn: string;
  moveOut?: string;
  inclusions: string;
};

type BackendProviderBooking = {
  booking_id: string;
  move_in_date: string;
  move_out_date: string | null;
  agreed_rent: number;
  agreed_deposit: number;
  agreed_lease_months: number;
  status: string;
  room: {
    room_id: string;
    room_name: string;
    room_type: string;
    property_name: string;
    area: string;
    address: string;
    inclusions: {
      wifi: boolean;
      water: boolean;
      electricity: boolean;
    };
  };
  renter: {
    renter_id: string;
    full_name: string;
    email: string;
    phone_number: string | null;
  };
};

type ProviderBookingsResponse = {
  success: boolean;
  total: number;
  bookings: BackendProviderBooking[];
};

type BackendProviderNegotiation = {
  negotiation_id: string;
  status: string;
  round_number: number;
  started_at: string | null;
  completed_at: string | null;
  room: {
    room_id: string;
    room_name: string;
    room_type: string;
    monthly_rent: number;
    deposit_amount: number;
    lease_months: number;
    area: string;
    property_name: string;
    address: string;
  };
  renter: {
    renter_id: string;
    full_name: string;
    email: string;
    phone_number: string | null;
  };
  offers: {
    offer_id: string;
    offered_by: string;
    offered_rent: number;
    offered_deposit: number;
    offered_lease_months: number;
    round_number: number;
    decision: string;
  }[];
  agreed_terms: {
    monthly_rent: number;
    deposit: number;
    lease_months: number;
  } | null;
};

type ProviderNegotiationsResponse = {
  success: boolean;
  total: number;
  negotiations: BackendProviderNegotiation[];
};

type BackendAvailability = {
  id: string;
  available_from: string;
  available_until: string | null;
  status: Listing["availabilityStatus"];
};

type BackendNegotiationPreferences = {
  min_rent: number;
  min_deposit: number;
  min_lease_months: number | null;
  max_lease_months: number | null;
  move_in_until: string | null;
  rent_negotiable: boolean;
  deposit_negotiable: boolean;
  lease_negotiable: boolean;
  rent_weight: number;
  deposit_weight: number;
  lease_weight: number;
};

type BackendRoom = {
  id: string;
  property_id: string;
  room_name: string;
  room_type: string;
  monthly_rent: number;
  deposit_amount: number;
  lease_months: number;
  description: string | null;
  wifi_included: boolean;
  water_included: boolean;
  electricity_included: boolean;
  is_active: boolean;
  cover_uri: string | null;
  availability: BackendAvailability[];
  negotiation_preferences: BackendNegotiationPreferences | null;
};

type BackendProperty = {
  id: string;
  property_name: string;
  address: string;
  area: string;
  specific_location: string | null;
  house_rules: string[];
  quiet_hours_start: string | null;
  additional_house_rules: string | null;
  description: string | null;
  verification_status: string;
  rooms?: BackendRoom[];
};

type PropertyResponse = {
  success: boolean;
  property: BackendProperty;
};

type RoomResponse = {
  success: boolean;
  room: BackendRoom;
};

type PropertiesResponse = {
  success: boolean;
  properties: BackendProperty[];
};

type PropertyInput = {
  property_name: string;
  address: string;
  area: string;
  specific_location: string;
  house_rules: string[];
  quiet_hours_start: string | null;
  additional_house_rules: string;
  description: string;
};

type RoomInput = {
  room_name: string;
  room_type: string;
  monthly_rent: number;
  deposit_amount: number;
  lease_months: number;
  description: string;
  wifi_included: boolean;
  water_included: boolean;
  electricity_included: boolean;
  is_active: boolean;
  availability: {
    id?: string;
    available_from: string;
    available_until: string | null;
    status: Listing["availabilityStatus"];
  }[];
  negotiation_preferences: {
    min_rent: number;
    min_deposit: number;
    min_lease_months: number;
    max_lease_months: number;
    move_in_until: string | null;
    rent_negotiable: boolean;
    deposit_negotiable: boolean;
    lease_negotiable: boolean;
    rent_weight: number;
    deposit_weight: number;
    lease_weight: number;
  };
};

const negotiableTerms = [
  "Monthly rent",
  "Security deposit",
  "Lease duration",
] as const;

function percentageWeights(preferences: BackendNegotiationPreferences | null) {
  if (!preferences) return ["34", "33", "33"];
  const weights = [
    preferences.rent_weight,
    preferences.deposit_weight,
    preferences.lease_weight,
  ];
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return ["34", "33", "33"];
  const rent = Math.round((weights[0] / total) * 100);
  const deposit = Math.round((weights[1] / total) * 100);
  return [String(rent), String(deposit), String(100 - rent - deposit)];
}

function mapListing(property: BackendProperty, room: BackendRoom): Listing {
  const availability =
    room.availability.find((item) => item.status === "available") ??
    room.availability[0];
  const preferences = room.negotiation_preferences;
  const negotiable: string[] = [];
  if (preferences?.rent_negotiable) negotiable.push(negotiableTerms[0]);
  if (preferences?.deposit_negotiable) negotiable.push(negotiableTerms[1]);
  if (preferences?.lease_negotiable) negotiable.push(negotiableTerms[2]);
  return {
    id: room.id,
    propertyId: property.id,
    availabilityId: availability?.id,
    availabilityStatus: availability?.status ?? "available",
    verificationStatus: property.verification_status,
    isActive: room.is_active,
    name: property.property_name,
    roomName: room.room_name,
    type: room.room_type,
    area: property.area,
    address: property.address,
    specificLocation: property.specific_location ?? "",
    description: property.description ?? "",
    roomDescription: room.description ?? "",
    coverUri: room.cover_uri ?? undefined,
    inclusions: [
      room.wifi_included && "Wi-Fi",
      room.water_included && "Water",
      room.electricity_included && "Electricity",
    ].filter((value): value is string => Boolean(value)),
    houseRules: property.house_rules ?? [],
    quietHoursStart: property.quiet_hours_start ?? "",
    additionalHouseRules: property.additional_house_rules ?? "",
    rent: String(room.monthly_rent),
    deposit: String(room.deposit_amount),
    lease: String(room.lease_months),
    availableFrom: availability?.available_from ?? "",
    availableUntil: availability?.available_until ?? "",
    negotiable,
    minRent: String(preferences?.min_rent ?? room.monthly_rent),
    minDeposit: String(preferences?.min_deposit ?? room.deposit_amount),
    minLease: String(preferences?.min_lease_months ?? room.lease_months),
    maxLease: String(preferences?.max_lease_months ?? room.lease_months),
    moveUntil:
      preferences?.move_in_until ?? availability?.available_until ?? "",
    weights: percentageWeights(preferences),
  };
}

function toPropertyInput(listing: Listing): PropertyInput {
  return {
    property_name: listing.name,
    address: createDapitanAddress(listing.area, listing.specificLocation),
    area: listing.area,
    specific_location: listing.specificLocation,
    house_rules: listing.houseRules,
    quiet_hours_start: listing.quietHoursStart || null,
    additional_house_rules: listing.additionalHouseRules,
    description: listing.description,
  };
}

function toRoomInput(listing: Listing): RoomInput {
  const weights = listing.weights.map((value) => Number(value) / 100);
  return {
    room_name: listing.roomName,
    room_type: listing.type,
    monthly_rent: Number(listing.rent),
    deposit_amount: Number(listing.deposit),
    lease_months: Number(listing.lease),
    description: listing.roomDescription,
    wifi_included: listing.inclusions.includes("Wi-Fi"),
    water_included: listing.inclusions.includes("Water"),
    electricity_included: listing.inclusions.includes("Electricity"),
    is_active: listing.isActive,
    availability: [
      {
        ...(listing.availabilityId ? { id: listing.availabilityId } : {}),
        available_from: listing.availableFrom,
        available_until: listing.availableUntil || null,
        status: listing.availabilityStatus,
      },
    ],
    negotiation_preferences: {
      min_rent: Number(listing.minRent),
      min_deposit: Number(listing.minDeposit),
      min_lease_months: Number(listing.minLease),
      max_lease_months: Number(listing.maxLease),
      move_in_until: listing.moveUntil || null,
      rent_negotiable: listing.negotiable.includes(negotiableTerms[0]),
      deposit_negotiable: listing.negotiable.includes(negotiableTerms[1]),
      lease_negotiable: listing.negotiable.includes(negotiableTerms[2]),
      rent_weight: weights[0],
      deposit_weight: weights[1],
      lease_weight: weights[2],
    },
  };
}

function formatCurrency(value: number): string {
  return `₱${value.toLocaleString("en-PH")}`;
}

export const providerService = {
  async listListings(): Promise<Listing[]> {
    const response = await apiRequest<PropertiesResponse>(
      "/api/agents/provider/properties",
    );
    return response.properties.flatMap((property) =>
      (property.rooms ?? []).map((room) => mapListing(property, room)),
    );
  },
  async createProperty(input: PropertyInput): Promise<BackendProperty> {
    const response = await apiRequest<PropertyResponse>(
      "/api/agents/provider/properties",
      { method: "POST", body: input },
    );
    return response.property;
  },
  async updateProperty(
    propertyId: string,
    input: PropertyInput,
  ): Promise<BackendProperty> {
    const response = await apiRequest<PropertyResponse>(
      `/api/agents/provider/properties/${encodeURIComponent(propertyId)}`,
      { method: "PATCH", body: input },
    );
    return response.property;
  },
  async createRoom(propertyId: string, input: RoomInput): Promise<BackendRoom> {
    const response = await apiRequest<RoomResponse>(
      `/api/agents/provider/properties/${encodeURIComponent(propertyId)}/rooms`,
      { method: "POST", body: input },
    );
    return response.room;
  },
  async updateRoom(roomId: string, input: RoomInput): Promise<BackendRoom> {
    const response = await apiRequest<RoomResponse>(
      `/api/agents/provider/rooms/${encodeURIComponent(roomId)}`,
      { method: "PATCH", body: input },
    );
    return response.room;
  },
  async listBookings(): Promise<ProviderBooking[]> {
    const response = await apiRequest<ProviderBookingsResponse>(
      "/api/agents/provider/bookings",
    );
    return response.bookings.map((booking) => {
      const inclusions: string[] = [];
      if (booking.room.inclusions.wifi) inclusions.push("Wi-Fi");
      if (booking.room.inclusions.water) inclusions.push("Water");
      if (booking.room.inclusions.electricity) inclusions.push("Electricity");
      return {
        id: booking.booking_id,
        listingId: booking.room.room_id,
        roomName: booking.room.room_name,
        roomType: booking.room.room_type,
        propertyName: booking.room.property_name,
        propertyAddress: booking.room.address,
        area: booking.room.area,
        renter: booking.renter.full_name,
        renterEmail: booking.renter.email,
        renterPhone: booking.renter.phone_number ?? undefined,
        status: booking.status,
        rent: formatCurrency(booking.agreed_rent),
        deposit: formatCurrency(booking.agreed_deposit),
        lease: `${booking.agreed_lease_months} months`,
        moveIn: booking.move_in_date,
        moveOut: booking.move_out_date ?? undefined,
        inclusions: inclusions.join(", ") || "None",
      };
    });
  },
  async listNegotiations(): Promise<ProviderNegotiation[]> {
    const response = await apiRequest<ProviderNegotiationsResponse>(
      "/api/agents/provider/negotiations",
    );
    return response.negotiations.map((negotiation) => ({
      id: negotiation.negotiation_id,
      listingId: negotiation.room.room_id,
      roomName: negotiation.room.room_name,
      roomType: negotiation.room.room_type,
      propertyName: negotiation.room.property_name,
      area: negotiation.room.area,
      address: negotiation.room.address,
      roomRent: negotiation.room.monthly_rent,
      roomDeposit: negotiation.room.deposit_amount,
      roomLeaseMonths: negotiation.room.lease_months,
      status: negotiation.status,
      finished:
        negotiation.completed_at !== null ||
        ["agreed", "no_agreement", "cancelled"].includes(negotiation.status),
      renterName: negotiation.renter.full_name,
      renterEmail: negotiation.renter.email,
      renterPhone: negotiation.renter.phone_number ?? undefined,
      roundNumber: negotiation.round_number,
      startedAt: negotiation.started_at ?? undefined,
      completedAt: negotiation.completed_at ?? undefined,
      offers: negotiation.offers.map((offer) => ({
        id: offer.offer_id,
        offeredBy: offer.offered_by,
        rent: offer.offered_rent,
        deposit: offer.offered_deposit,
        leaseMonths: offer.offered_lease_months,
        roundNumber: offer.round_number,
        decision: offer.decision,
      })),
      agreedTerms: negotiation.agreed_terms
        ? {
            rent: negotiation.agreed_terms.monthly_rent,
            deposit: negotiation.agreed_terms.deposit,
            leaseMonths: negotiation.agreed_terms.lease_months,
          }
        : undefined,
    }));
  },
};

const blankListing = (): Listing => ({
  id: "",
  isActive: true,
  availabilityStatus: "available",
  name: "",
  roomName: "",
  type: "",
  area: "",
  address: "",
  specificLocation: "",
  description: "",
  inclusions: [],
  houseRules: [],
  quietHoursStart: "",
  additionalHouseRules: "",
  rent: "",
  deposit: "",
  lease: "",
  roomDescription: "",
  availableFrom: "",
  availableUntil: "",
  negotiable: [],
  minRent: "",
  minDeposit: "",
  minLease: "",
  maxLease: "",
  moveUntil: "",
  weights: ["34", "33", "33"],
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
  const result = useBackendRead(
    providerService.listListings,
    user?.role === "provider",
  );
  const [draft, setDraft] = useState(blankListing);

  return (
    <Context.Provider
      value={{
        listings: result.data ?? [],
        loading: result.loading,
        error: result.error,
        reload: result.reload,
        draft,
        update: (changes) =>
          setDraft((previous) => ({ ...previous, ...changes })),
        start: (listing) => setDraft(listing ?? blankListing()),
        save: async () => {
          const property = draft.propertyId
            ? await providerService.updateProperty(
                draft.propertyId,
                toPropertyInput(draft),
              )
            : await providerService.createProperty(toPropertyInput(draft));
          const propertyDraft = {
            ...draft,
            propertyId: property.id,
            verificationStatus: property.verification_status,
          };
          setDraft(propertyDraft);

          const room = draft.id
            ? await providerService.updateRoom(
                draft.id,
                toRoomInput(propertyDraft),
              )
            : await providerService.createRoom(
                property.id,
                toRoomInput(propertyDraft),
              );
          // Preserve the saved room ID even if image upload fails.
          setDraft({
            ...propertyDraft,
            id: room.id,
            availabilityId: mapListing(property, room).availabilityId,
          });

          let coverUri = draft.coverUri;

          if (
            draft.coverUri &&
            (draft.coverUri.startsWith("file:") ||
              draft.coverUri.startsWith("content:") ||
              draft.coverUri.startsWith("blob:") ||
              draft.coverUri.startsWith("data:"))
          ) {
            const formData = new FormData();

            if (Platform.OS === "web") {
              // Web browsers require an actual Blob.
              const response = await fetch(draft.coverUri);

              if (!response.ok) {
                throw new Error("Could not read the selected image.");
              }

              const blob = await response.blob();

              const mimeType = blob.type || "image/jpeg";

              const extension =
                mimeType === "image/png"
                  ? "png"
                  : mimeType === "image/webp"
                    ? "webp"
                    : mimeType === "image/gif"
                      ? "gif"
                      : "jpg";

              formData.append("files", blob, `room-cover.${extension}`);
            } else {
              // Native Android and iOS image upload.
              const suffix = draft.coverUri.split(".").pop()?.toLowerCase();

              const extension =
                suffix === "png" ? "png" : suffix === "webp" ? "webp" : "jpg";

              formData.append("files", {
                uri: draft.coverUri,
                name: `room-cover.${extension}`,
                type: `image/${extension === "jpg" ? "jpeg" : extension}`,
              } as unknown as Blob);
            }

            const uploaded = await apiUpload<{
              images: {
                image_url: string;
                is_primary: boolean;
              }[];
            }>(`/api/images/rooms/${encodeURIComponent(room.id)}`, formData);

            coverUri =
              uploaded.images.find((image) => image.is_primary)?.image_url ??
              uploaded.images[0]?.image_url;
          }
          const saved = mapListing(property, room);
          if (coverUri) saved.coverUri = coverUri;
          result.setData((previous) => [
            ...(previous ?? []).filter((item) => item.id !== saved.id),
            saved,
          ]);
          setDraft(saved);
          result.reload();
          return saved.id;
        },
        reset: () => {
          result.setData(undefined);
          setDraft(blankListing());
          result.reload();
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useProvider() {
  const context = useContext(Context);
  if (!context) throw new Error("ProviderStore missing");
  return context;
}
