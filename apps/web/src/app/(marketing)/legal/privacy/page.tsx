import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { privacySections, legalUpdated } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return (
    <LegalPage
      current="/legal/privacy/"
      title="Privacy notice"
      intro="How personal data is handled for schools, parents, guardians and learners under the Kenya Data Protection Act, 2019."
      updated={legalUpdated}
      sections={privacySections}
    />
  );
}
