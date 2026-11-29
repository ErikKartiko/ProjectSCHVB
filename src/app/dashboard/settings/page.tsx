import { requireLecturer } from "@/lib/auth";
import { AccountSettings } from "@/components/account-settings";

export const dynamic = "force-dynamic";

export default async function AccountSettingsPage() {
  const user = await requireLecturer();
  return <AccountSettings name={user.name} email={user.email} roleLabel="Dosen" nidn={user.nidn} />;
}