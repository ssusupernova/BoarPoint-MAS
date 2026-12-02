import { Redirect } from "expo-router";
import { useSession } from "@/features/access/session";
import { ProviderStage } from "@/features/provider/screens";
export default function ProviderIndex() {
  const { user } = useSession();
  if (!user || user.role !== "provider") return <Redirect href="/auth/login" />;
  return <ProviderStage />;
}
