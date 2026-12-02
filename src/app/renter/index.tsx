import { Redirect } from "expo-router";
import { useSession } from "@/features/access/session";
import { Requirements } from "@/features/renter/screens";
export default function RenterHome() {
  const { user } = useSession();
  if (!user || user.role !== "renter") return <Redirect href="/auth/login" />;
  return <Requirements />;
}
