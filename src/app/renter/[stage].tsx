import { Redirect, useLocalSearchParams } from "expo-router";
import { useSession } from "@/features/access/session";
import { RenterStage } from "@/features/renter/screens";
export default function StageRoute() {
  const { user } = useSession();
  const { stage } = useLocalSearchParams<{ stage: string }>();
  if (!user || user.role !== "renter") return <Redirect href="/auth/login" />;
  return <RenterStage stage={stage} />;
}
