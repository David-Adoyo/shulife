import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { dpaSections, legalUpdated } from "@/lib/legal";

export const metadata: Metadata = { title: "Data processing agreement" };

export default function DpaPage() {
  return (
    <LegalPage
      current="/legal/dpa/"
      title="Data processing agreement"
      intro="The terms under which Shulife processes personal data on behalf of each school."
      updated={legalUpdated}
      sections={dpaSections}
    />
  );
}
