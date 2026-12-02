import { redirect } from "next/navigation";

export default function LiveChatSettingsRedirectPage() {
  redirect("/admin/settings/general#live-chat");
}
