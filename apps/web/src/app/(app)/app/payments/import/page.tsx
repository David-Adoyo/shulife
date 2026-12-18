import Link from "next/link";
import { redirect } from "next/navigation";
import { school } from "@/lib/db";
import { Card, PageTitle } from "@/components/app/ui";
import { BankImport } from "@/components/app/bank-import";
import { can, getSession } from "@/lib/session";

export const metadata = { title: "Import a bank statement" };

export default async function BankImportPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await getSession();
  if (!can.manualReceipt(session.role)) redirect("/app/payments/");
  const { error } = await searchParams;
  const s = await school();
  const campuses = s.campuses.filter((c) => !session.campusId || c.id === session.campusId).map((c) => ({ id: c.id, name: c.name }));
  return (
    <>
      <PageTitle
        title="Import a bank statement"
        sub="For parents who pay by bank transfer or deposit. Each line is matched the same way as M-Pesa: by admission number in the narrative, then by name."
        action={
          <Link href="/app/payments/" className="text-sm font-semibold text-navy-900 underline">
            Back to payments
          </Link>
        }
      />
      {error && <p className="mb-4 rounded-xl bg-due/10 p-4 text-sm text-due">The statement couldn’t be read again. Please check it once more and import.</p>}
      <Card>
        <BankImport campuses={campuses} defaultCampus={session.campusId ?? campuses[0]?.id ?? ""} />
      </Card>
      <p className="mt-4 text-sm text-ink-600">
        Download the statement from your bank’s online banking as Excel or CSV. Most Kenyan banks put a few title lines above the table; Shulife finds the header row itself. Lines that don’t match a family wait in the{" "}
        <Link href="/app/review/" className="underline">
          review queue
        </Link>
        , like any other payment.
      </p>
    </>
  );
}
