import type { LegalSection } from "@/components/legal-page";
import { site } from "@/lib/site";

export const legalUpdated = "18 December 2026";

const email = site.supportEmail ?? "support@shulife.co.ke";
const Mail = () => <a href={`mailto:${email}`} className="font-semibold text-navy-900 underline decoration-gold-500 underline-offset-4">{email}</a>;
const odpc = site.odpcRegNo
  ? <>Shulife is registered with the Office of the Data Protection Commissioner (ODPC) as a data processor, registration number {site.odpcRegNo}.</>
  : <>Shulife’s registration with the Office of the Data Protection Commissioner (ODPC) as a data processor is in progress. We will publish the registration number here once it is issued.</>;

export const subprocessors = [
  ["Supabase", "Database, file storage and staff and parent sign-in", "Ireland (EU, eu-west-1)"],
  ["Vercel", "Hosting of the website and application", "United States, with a global edge network"],
  ["Resend", "Sending emails: sign-in links, invitations and school summaries", "Ireland (EU, eu-west-1)"],
  ["Safaricom (M-Pesa Daraja)", "Payment notifications for a school’s own Paybill or Till", "Kenya"],
] as const;

export const privacySections: LegalSection[] = [
  {
    h: "Who this notice is for",
    body: (
      <>
        <p>This notice explains how personal data is handled when a school uses Shulife: for parents and guardians, for learners, for school staff, and for people who contact us or book a demo on this website.</p>
        <p>Shulife is software that schools in Kenya use to share notices, the school calendar, results, attendance, documents and fee statements with families, and to match fee payments made to the school’s own M-Pesa Paybill or bank account.</p>
      </>
    ),
  },
  {
    h: "Who is responsible for your data",
    body: (
      <>
        <p><b>Your school is the data controller.</b> The school decides what information it holds about its learners, families and staff and what it shares with you. Questions about your child’s records, or requests to see or correct them, should go to your school first.</p>
        <p><b>Shulife is the data processor.</b> We store and process that information only on the school’s instructions, under a data processing agreement with each school, as the Data Protection Act, 2019 requires.</p>
        <p><b>For this website</b> (demo bookings and messages to us), Shulife is the data controller.</p>
        <p>{odpc}</p>
      </>
    ),
  },
  {
    h: "What we hold",
    body: (
      <>
        <p><b>About learners:</b> name, admission number, class and stream, enrolment status, boarding or day status, transport route, fee charges and payments, and, where the school uses these features, marks, teacher comments, attendance and documents the school shares about that learner.</p>
        <p><b>About parents and guardians:</b> name, phone number, email address if given, which learners you are linked to, payments and receipts, replies to notices and events, and questions you send the school.</p>
        <p><b>About staff:</b> name, email, role and campus, sign-in records, and a record of the actions they take in Shulife.</p>
        <p><b>What we never collect:</b> learners’ photos, health or medical information, national ID numbers or birth certificates, religion or ethnicity. Learners do not have accounts and are never messaged directly.</p>
      </>
    ),
  },
  {
    h: "Why we use it",
    body: (
      <ul>
        <li>To show each family the notices, dates, results, documents and fee statements their school has chosen to share with them, and nobody else’s.</li>
        <li>To match a fee payment to the right family and learner, split it between siblings and issue a receipt.</li>
        <li>To let staff do their work, each seeing only what their role needs.</li>
        <li>To keep the records secure, keep an audit trail and meet legal obligations, such as keeping financial records.</li>
        <li>To answer demo requests and support questions.</li>
      </ul>
    ),
  },
  {
    h: "Children’s data",
    body: (
      <>
        <p>We treat learners’ data with extra care and in the child’s best interests, as section 33 of the Data Protection Act requires. The school is responsible for obtaining any consent needed from a parent or guardian.</p>
        <ul>
          <li>Results and documents reach parents only after the school has approved and published them.</li>
          <li>A parent sees only the learners they are linked to. Links are made by the school, or confirmed by the school when a parent asks for one.</li>
          <li>Class teachers see only their own classes, and never fee amounts or family contact details.</li>
        </ul>
      </>
    ),
  },
  {
    h: "Messages we send",
    body: (
      <>
        <p>Shulife sends emails such as sign-in links, staff invitations and summaries for school leaders. Where a school turns on SMS or WhatsApp, messages such as receipts or fee reminders go only to guardians the school has on record, and WhatsApp messages only to guardians who have opted in. To stop WhatsApp or SMS messages, or change how you are contacted, ask your school and it will update your preferences.</p>
      </>
    ),
  },
  {
    h: "Who else sees it",
    body: (
      <>
        <p>We do not sell personal data and do not use it for advertising. We use these service providers to run Shulife:</p>
        <ul>
          {subprocessors.map(([n, what, where]) => (
            <li key={n}><b>{n}</b>: {what}. Location: {where}.</li>
          ))}
        </ul>
        <p>Some of these providers store or process data outside Kenya. We only use providers that give appropriate safeguards for personal data, as section 48 of the Act requires. We may also disclose data where Kenyan law requires it.</p>
      </>
    ),
  },
  {
    h: "How long we keep it",
    body: (
      <ul>
        <li><b>Financial records</b> (charges, payments, receipts): at least five years after the end of the year they relate to, as Kenyan tax law requires, then deleted or anonymised unless the school asks us to keep them longer.</li>
        <li><b>Contact details of families who have left:</b> reduced to the minimum the school needs within 12 months of the learner leaving.</li>
        <li><b>Results, attendance and documents:</b> for as long as the school keeps the learner’s record, then deleted when the school asks or when its agreement with us ends.</li>
        <li><b>Demo requests:</b> up to 24 months after our last contact, unless you become a customer.</li>
      </ul>
    ),
  },
  {
    h: "How we protect it",
    body: (
      <ul>
        <li>Each school’s data is kept separate, with access rules enforced inside the database itself.</li>
        <li>Data is encrypted in transit and at rest.</li>
        <li>Directors, head teachers and bursars must use a second sign-in step from an authenticator app.</li>
        <li>Changes to money, permissions and records are written to an audit log that cannot be edited.</li>
      </ul>
    ),
  },
  {
    h: "Your rights",
    body: (
      <>
        <p>Under the Data Protection Act, 2019 you have the right to be told how your data is used, to see it, to have it corrected or deleted, and to object to its use. Ask your school first, since it controls your records; we will help the school respond. For data about this website, write to <Mail />.</p>
        <p>If you are not satisfied, you can complain to the Office of the Data Protection Commissioner at <a href="https://www.odpc.go.ke" className="underline decoration-gold-500 underline-offset-4">odpc.go.ke</a>.</p>
      </>
    ),
  },
  {
    h: "Contact and changes",
    body: (
      <p>Questions about this notice: <Mail />. We will post any changes on this page and update the date at the top.</p>
    ),
  },
];

export const termsSections: LegalSection[] = [
  {
    h: "About these terms",
    body: (
      <p>These terms are the agreement between Shulife and a school (“you”) that uses Shulife. The person accepting them confirms they are authorised to do so for the school. Parents and guardians who use a family page are covered by the school’s own relationship with them and by our <a href="/legal/privacy/" className="underline decoration-gold-500 underline-offset-4">privacy notice</a>.</p>
    ),
  },
  {
    h: "The service",
    body: (
      <p>Shulife provides software for communication with families (notices, calendar, enquiries), academics (results and attendance), sharing learner documents, and fees (statements, payment matching, receipts and approvals). We may improve or change features over time, and will tell you in advance about any change that removes something you rely on.</p>
    ),
  },
  {
    h: "Accounts and staff access",
    body: (
      <ul>
        <li>The school’s director manages which staff have access and their roles, and is responsible for removing staff who leave.</li>
        <li>Staff must keep their sign-in details and authenticator codes private and not share accounts.</li>
        <li>You are responsible for the accuracy of the information your staff enter, such as fee structures, class lists and results.</li>
      </ul>
    ),
  },
  {
    h: "Money stays with the school",
    body: (
      <p>Parents pay the school directly, into the school’s own Paybill, Till or bank account. Shulife never receives, holds or moves school fees. Shulife is not a bank, payment service provider or escrow, and is not responsible for the M-Pesa or banking services themselves.</p>
    ),
  },
  {
    h: "Fees and billing",
    body: (
      <ul>
        <li>The subscription is charged per enrolled learner per term{site.pricePerLearnerTerm != null ? <>, currently KSh {site.pricePerLearnerTerm} per learner per term, subject to a minimum per school set out in your quote</> : <>, at the rate in your quote</>}.</li>
        <li>You pay nothing until Shulife has matched your school’s first payment automatically.</li>
        <li>Invoices are due within 30 days. If a subscription is overdue, we may limit new features, but payment matching, receipts and parents’ balances keep working so families are never affected.</li>
        <li>Prices may change from the next term, with at least 60 days’ notice.</li>
      </ul>
    ),
  },
  {
    h: "Your data",
    body: (
      <p>The school owns its data. We process it only to provide Shulife and as set out in the <a href="/legal/dpa/" className="underline decoration-gold-500 underline-offset-4">data processing agreement</a>, which forms part of these terms. You can download your school’s reports and statements at any time, and we will provide a full export of your data on request, including for 60 days after you leave.</p>
    ),
  },
  {
    h: "Acceptable use",
    body: (
      <ul>
        <li>Use Shulife only for the school’s own legitimate purposes and in line with Kenyan law.</li>
        <li>Send messages only to families of the school, and respect their choices about how they are contacted.</li>
        <li>Do not try to access other schools’ data, test the system’s security without our written permission, or overload the service.</li>
      </ul>
    ),
  },
  {
    h: "Availability and support",
    body: (
      <p>We aim to keep Shulife available at all times, apart from planned maintenance, which we schedule outside school hours where possible. Support is by email at <Mail /> on working days.</p>
    ),
  },
  {
    h: "Liability",
    body: (
      <p>We take reasonable care in providing Shulife, but we cannot guarantee it will be free of errors. Staff should check flagged payments and approvals before acting on them. To the extent the law allows, our total liability in any 12 months is limited to the fees you paid us in that period, and neither party is liable for indirect losses. Nothing limits liability that cannot be limited under Kenyan law.</p>
    ),
  },
  {
    h: "Ending the agreement",
    body: (
      <p>You may stop using Shulife at the end of any term by giving 30 days’ notice. We may end the agreement if you seriously breach these terms and do not fix the breach within 30 days of being told. When the agreement ends, we return or delete your data as the data processing agreement sets out.</p>
    ),
  },
  {
    h: "General",
    body: (
      <p>These terms are governed by the laws of Kenya, and disputes are for the courts of Kenya. If we change these terms, we will give you at least 30 days’ notice. Questions: <Mail />.</p>
    ),
  },
];

export const dpaSections: LegalSection[] = [
  {
    h: "Parties and roles",
    body: (
      <p>This agreement is between the school (the <b>data controller</b>) and Shulife (the <b>data processor</b>) under the Data Protection Act, 2019 and the Data Protection (General) Regulations, 2021. It applies to all personal data Shulife processes for the school and forms part of the <a href="/legal/terms/" className="underline decoration-gold-500 underline-offset-4">terms of service</a>.</p>
    ),
  },
  {
    h: "What is processed",
    body: (
      <ul>
        <li><b>People:</b> learners, parents and guardians, sponsors, and school staff.</li>
        <li><b>Data:</b> names, admission numbers, classes, contact details of guardians and staff, fee charges, payments and receipts, results, attendance, documents the school shares, messages and replies, and audit records.</li>
        <li><b>Purpose:</b> providing Shulife to the school, as described in the terms of service.</li>
        <li><b>Duration:</b> for as long as the school uses Shulife, plus the return and deletion period below.</li>
      </ul>
    ),
  },
  {
    h: "Shulife’s commitments",
    body: (
      <ul>
        <li>Process personal data only on the school’s documented instructions, including those given through its use of Shulife, and tell the school if an instruction appears to break the law.</li>
        <li>Make sure everyone with access to the data is bound by confidentiality.</li>
        <li>Not use the school’s data for any other purpose, including advertising or selling it.</li>
        <li>Help the school respond to requests from data subjects and to the ODPC, and with data protection impact assessments.</li>
        <li>Provide the information the school reasonably needs to show compliance, and allow reasonable audits with notice.</li>
      </ul>
    ),
  },
  {
    h: "Security",
    body: (
      <ul>
        <li>Separation between schools and campuses enforced by row-level security in the database.</li>
        <li>Role-based access: each staff role sees only what it needs; teachers never see fees or family contacts.</li>
        <li>Encryption in transit (TLS) and at rest; guardian phone numbers stored as salted hashes for matching.</li>
        <li>Two-step sign-in for directors, head teachers and bursars.</li>
        <li>Append-only financial records and an audit log that cannot be edited.</li>
      </ul>
    ),
  },
  {
    h: "Sub-processors",
    body: (
      <>
        <p>The school gives general authorisation for Shulife to use these sub-processors:</p>
        <ul>
          {subprocessors.map(([n, what, where]) => (
            <li key={n}><b>{n}</b>: {what} ({where})</li>
          ))}
        </ul>
        <p>We will give at least 30 days’ notice of any new sub-processor, and the school may object on reasonable data protection grounds. Each sub-processor is bound by data protection obligations at least as strict as these. Where data is transferred outside Kenya, we rely on appropriate safeguards under section 48 of the Act.</p>
      </>
    ),
  },
  {
    h: "Personal data breaches",
    body: (
      <p>Shulife will notify the school without undue delay, and in any case within 48 hours of becoming aware of a breach affecting the school’s data, with the information the school needs to notify the ODPC within 72 hours and, where required, the people affected, as section 43 of the Act requires.</p>
    ),
  },
  {
    h: "Retention, return and deletion",
    body: (
      <p>During the agreement, data is kept as described in the <a href="/legal/privacy/" className="underline decoration-gold-500 underline-offset-4">privacy notice</a>. When the agreement ends, the school can ask for an export of its data for 60 days. After that, Shulife deletes the school’s personal data within a further 30 days, except records the law requires us to keep, which are kept securely only for that purpose.</p>
    ),
  },
  {
    h: "Contact",
    body: <p>Data protection questions: <Mail />.</p>,
  },
];
