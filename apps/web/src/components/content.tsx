import { Icon } from "./icons";
import type { Feature } from "./shared";

export const pillars: Feature[] = [
  { t: "Notices that reach the right families", d: "Send to the whole school, a campus, a grade, one class, a bus route or boarders, in English and Kiswahili. See who has read and confirmed.", icon: Icon.Bell },
  { t: "Calendar and replies", d: "Exams, meetings, trips and closures in one calendar. Parents answer Yes, No or Maybe, and you see the numbers.", icon: Icon.Calendar },
  { t: "Questions from parents", d: "Parents ask the school from their own page. Staff answer from one queue, and both sides keep the history.", icon: Icon.Inbox },
  { t: "Results, approved before parents see them", d: "Teachers enter marks, the head approves and publishes. Corrections need a reason and keep the old mark on record.", icon: Icon.Book },
  { t: "Daily attendance", d: "Class teachers take the register in a minute. Parents see their own child’s attendance, nobody else’s.", icon: Icon.Clipboard },
  { t: "Private documents for each learner", d: "Upload a class results sheet or list once. Each family receives only their own child’s row, after a staff member checks it.", icon: Icon.Doc },
  { t: "Fees matched to the right child", d: "M-Pesa and bank payments matched, split between siblings and receipted. The bursar only checks what Shulife can’t place.", icon: Icon.Match },
  { t: "Two people for every money change", d: "Waivers, credits, refunds and moved payments need a second person to approve, and every step is logged.", icon: Icon.Shield },
];

export const securityPromises: Feature[] = [
  { t: "Each family sees only their own children", d: "A parent can open their own children’s notices, results, documents and fees, and nothing about any other family.", icon: Icon.Users },
  { t: "Staff see what their role needs", d: "Class teachers see their own classes and never fee amounts. Bursars don’t see marks. Directors see everything.", icon: Icon.Eye },
  { t: "Your fees never touch us", d: "Payments go straight to the school’s own Paybill or bank. Shulife only reads the confirmation.", icon: Icon.Bank },
  { t: "Nothing is quietly changed", d: "Published results, payments and approvals are never edited or deleted. Corrections are new entries with a reason and a name.", icon: Icon.Lock },
];

export const faqSchools = [
  ["Is Shulife a fees app?", "No. Fees are one part. Shulife is where your school and its families meet: notices, the calendar, questions, results, attendance, documents and fee statements, all in one place for each family."],
  ["Does it replace our school system?", "No. Shulife handles everything the school shares with parents. It works next to Zeraki, spreadsheets or any other system, with imports from Excel."],
  ["Do parents need an app?", "No. Parents open their family page from a link or sign in with their email. It loads on a basic smartphone and a slow connection, in English or Kiswahili."],
  ["Can a parent see another child’s marks?", "No. Results and documents are delivered per learner, only to that learner’s linked parents and only after staff approve them."],
  ["Can teachers see fees?", "No. Class teachers see their own classes’ marks and attendance, and whether a learner is cleared for an exam or trip. They never see amounts."],
  ["Do we need a new Paybill?", "No. Shulife works with your existing M-Pesa Paybill or Till and your bank account. Parents keep paying where they pay today."],
  ["Is our data safe?", "Each school’s data is kept separate, staff sign in with a second step, and every published result, payment and approval is logged. We collect the minimum about children."],
  ["How long does setup take?", "Most schools are set up in an afternoon: import learners and parents from Excel, add classes and staff, then switch on the parts you want to use. We can do it with you."],
  ["What happens to our records if we stop using Shulife?", "They stay yours. You can export learners, families, notices, results and payment history at any time."],
] as const;

export const faqParents = [
  ["What is Shulife?", "Your child’s school uses Shulife to send you notices, dates, results, documents and fee statements. Everything for all your children is on one page."],
  ["How do I sign in?", "Open the link in any message from the school, or go to the parent sign-in page and enter the email the school has for you. We send you a link to open on the same phone."],
  ["Who can see my child’s results?", "Only you, any other parent the school has linked to your child, and the school staff who need to. Other parents never see anything about your family."],
  ["How do I pay school fees?", "Use M-Pesa Paybill with your school’s business number. For the account number, enter your child’s admission number, or your family code to pay for all your children at once."],
  ["I paid the wrong account number. What now?", "Don’t worry. Shulife also looks at your registered phone number and the name in the reference. If it still isn’t sure, the bursar checks it and you get your receipt once it is matched."],
  ["How do I check my balance?", "Send BALANCE (or SALIO) on WhatsApp to your school’s number from your registered phone. You can also open the link in any message from the school."],
  ["Do I need to download an app or create a password?", "No. Everything works with M-Pesa, SMS and WhatsApp. The parent portal opens from a link or a code sent by SMS."],
  ["Can I pay in instalments?", "Yes, if your school offers payment plans. Reply PLAN (or MPANGO) on WhatsApp, or contact the bursar, to agree instalments. You get a reminder before each one."],
] as const;

export const faqBilling = [
  ["How is Shulife priced?", "Per enrolled learner, per term, with every part included: communication, calendar, academics, documents and fees. Nothing to pay until your first payment is matched automatically."],
  ["What if our subscription is overdue?", "Your account becomes read-only after a grace period, but parents keep their access, and payment matching, receipts and balances never stop."],
  ["Can we export our data?", "Yes, at any time: learners, families, notices, results, balances, payments and receipts."],
] as const;
