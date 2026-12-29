import SiteInfoPage from "@/app/admin/site/page";
import type { AppLocale } from "@/lib/i18n";
import { requireAdminPage } from "@/lib/require-admin";

export default async function LocalizedAdminSitePage({ params }: { params: { locale: string } }) {
  await requireAdminPage(params.locale);
  return <SiteInfoPage params={{ locale: params.locale as AppLocale }} />;
}
