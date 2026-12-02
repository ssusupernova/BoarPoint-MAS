import { Redirect } from "expo-router";
import { ProviderWorkspace } from "./workspace";

export { ProviderTabs } from "./tabs";

const stages = ["listings", "add", "terms", "agent", "review", "listing", "negotiations", "negotiation", "bookings", "booking"];
export function ProviderStage({ stage = "listings" }: { stage?: string }) {
  return stages.includes(stage) ? <ProviderWorkspace key={stage} stage={stage} /> : <Redirect href="/provider" />;
}
