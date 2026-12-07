import { getCachedHomepageContent } from "@/lib/public-data";
import type { FooterSettings } from "@/lib/placeholder-data";
import { FooterClient } from "./footer-client";

export async function Footer() {
  let initialFooterSettings: FooterSettings | null = null;
  let initialSecondaryMenu: any[] | null = null;

  try {
    const data = await getCachedHomepageContent();
    if (data?.footer) {
      initialFooterSettings = data.footer as FooterSettings;
      initialSecondaryMenu = data.secondaryMenu || data.footer.secondaryMenu || null;
    } else if (data?.secondaryMenu) {
      initialSecondaryMenu = data.secondaryMenu;
    }
  } catch (error) {
    console.warn("Could not load footer settings on server, client will retry with skeleton.", error);
  }

  return (
    <FooterClient
      initialFooterSettings={initialFooterSettings}
      initialSecondaryMenu={initialSecondaryMenu}
    />
  );
}
