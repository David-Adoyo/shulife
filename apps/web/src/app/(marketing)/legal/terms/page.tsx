import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { termsSections, legalUpdated } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <LegalPage
      current="/legal/terms/"
      title="Terms of service"
      intro="The agreement between Shulife and the schools that use it."
      updated={legalUpdated}
      sections={termsSections}
    />
  );
}
