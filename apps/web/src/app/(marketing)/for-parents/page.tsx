import type { Metadata } from "next";
import { ParentsHelp } from "@/components/parents-help";
import { CtaBand } from "@/components/shared";

export const metadata: Metadata = {
  title: "For parents · Msaada kwa wazazi",
  description: "Your family page on Shulife: notices, the school calendar, results, attendance, documents and fees for all your children, how to sign in, and how to pay with M-Pesa. In English and Kiswahili.",
};

export default function ForParentsPage() {
  return (
    <>
      <ParentsHelp />
      <CtaBand
        title={
          <>
            Is your school on Shulife yet?
          </>
        }
        body="If not, mention it to the head teacher or director. You’d get notices, dates, results and receipts for all your children on one page, with nothing to download."
      />
    </>
  );
}
