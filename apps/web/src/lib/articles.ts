import type { PhotoName } from "@/components/shared";

export type Article = {
  slug: string;
  title: string;
  audience: "Bursars" | "Directors" | "Head teachers" | "Teachers" | "Parents";
  summary: string;
  photo: PhotoName;
  alt: string;
  readMins: number;
  sections: { h: string; p?: string[]; list?: string[] }[];
};

/* Each guide answers one question a school team asks (§9.4). No statistics,
 * customer names or claims that need a source. */
export const articles: Article[] = [
  {
    slug: "school-notices-parents-read",
    title: "How to send school notices that parents actually read",
    audience: "Head teachers",
    summary: "Why notices get missed, and a short routine that gets the right message to the right parents and tells you who still hasn’t seen it.",
    photo: "parent",
    alt: "A mother checking her phone at the school gate",
    readMins: 5,
    sections: [
      {
        h: "Why notices get missed",
        p: [
          "Most schools send notices through a parents’ WhatsApp group, a printed slip in the school bag, or both. In a busy group the notice is buried within hours. Slips get lost between the classroom and home. And a notice meant for one class goes to every parent in the school, so parents learn to skim.",
        ],
      },
      {
        h: "Send it only to the families it concerns",
        list: [
          "A Grade 4 trip goes to Grade 4 parents, not the whole school.",
          "A change to Route 2 goes to families on Route 2.",
          "A boarding notice goes to boarders’ parents.",
          "Save “whole school” for things that really concern everyone, so parents keep reading those.",
        ],
      },
      {
        h: "Write it so it can be acted on",
        list: [
          "Put the action and the date in the first line: “Science trip on Friday 12 Feb. Please confirm by Monday.”",
          "Send it in both English and Kiswahili where your families need it.",
          "Ask one clear question if you need an answer, such as “Will your child attend?”, rather than asking parents to reply in the group.",
          "Mark it urgent only when it is. If every notice is urgent, none is.",
        ],
      },
      {
        h: "Follow up the families who haven’t seen it",
        p: [
          "The useful number is not how many parents a notice was sent to, but how many have read it. Two days before the deadline, contact only the families who haven’t opened or confirmed it, by phone or a short message.",
        ],
      },
      {
        h: "How Shulife helps",
        p: [
          "In Shulife you choose the campus, grades, classes, routes or boarders a notice is for, write it in English and Kiswahili, and ask parents to confirm or answer a question. Each family sees it on their own page, and you see who has read it, who confirmed and who hasn’t opened it yet. Class teachers can draft notices for their own class, and nothing goes out until the head approves.",
        ],
      },
    ],
  },
  {
    slug: "share-results-with-parents",
    title: "Sharing results with parents without printed slips or mistakes",
    audience: "Teachers",
    summary: "A simple way to get each learner’s results to their own parents, checked before they go out and correctable without confusion.",
    photo: "classroom",
    alt: "A teacher helping pupils with their exercise books",
    readMins: 5,
    sections: [
      {
        h: "What goes wrong today",
        p: [
          "Results are usually typed into a class spreadsheet, printed as slips and sent home with the child. Slips get lost or opened by the wrong person. A wrong mark is noticed only when a parent complains, and by then a corrected slip has to chase the first one.",
        ],
      },
      {
        h: "Check before anything goes out",
        list: [
          "Have the class teacher enter or upload the marks, and someone else, usually the head, check and approve them.",
          "The person who entered the marks should not be the one who approves them.",
          "Look for the usual problems before approving: missing learners, marks out of range, a totals row mistaken for a learner.",
        ],
      },
      {
        h: "Each parent sees only their own child",
        p: [
          "A class list should never reach parents as it is. Each family should receive only their own child’s row: the marks, the band and the teacher’s comment. Nothing about any other learner.",
        ],
      },
      {
        h: "Correct openly",
        p: [
          "If a published mark is wrong, withdraw or reopen it with a short reason, fix it and publish again. Keep the old mark on record, so if a parent asks what changed you can show them.",
        ],
      },
      {
        h: "How Shulife helps",
        p: [
          "Teachers enter marks in Shulife or upload the results sheet they already have in Excel, Word or PDF. Shulife matches each row to a learner by admission number, the head reviews and approves, and each parent then sees only their own child’s results on their family page, with attendance alongside. Corrections need a reason and keep the old value.",
        ],
      },
    ],
  },
  {
    slug: "reconcile-mpesa-school-fees",
    title: "How to reconcile M-Pesa school fee payments without losing a week",
    audience: "Bursars",
    summary: "A practical routine for matching Paybill payments to learners, and what to do with the ones that don’t match.",
    photo: "bursar",
    alt: "A bursar working at her laptop",
    readMins: 6,
    sections: [
      {
        h: "Why start-of-term reconciliation takes so long",
        p: [
          "When parents pay school fees through M-Pesa Paybill, every payment carries an account reference typed by the parent. Some type the admission number exactly. Many type it with “ADM” in front, add the grade, use a child’s name, or leave it blank. Others pay from a grandparent’s or an employer’s phone.",
          "Matching those payments to the right learner by hand, especially in the first weeks of term, is slow, and every mistake becomes a disputed balance later.",
        ],
      },
      {
        h: "A simple daily routine",
        list: [
          "Export the day’s Paybill statement at the same time every day.",
          "Clean up references first: remove “ADM”, “NO”, spaces, dashes and leading zeros, then look for exact admission numbers.",
          "Match the rest by the payer’s phone number against the guardian phone numbers you hold.",
          "Look for names and grades in the reference (“KAMAU GRADE 4”) and check them against the class list.",
          "Park anything still uncertain in a separate list, never guess, and call the parent the same day.",
          "Send a receipt for every matched payment before you close for the day.",
        ],
      },
      {
        h: "Handle families, not just learners",
        p: [
          "One payment often covers several children. Agree a written rule for sharing family payments, for example, oldest balance first, or in proportion to each child’s balance, and apply it every time. Tell parents how their payment was shared so they can ask for a change early, not at the end of term.",
        ],
      },
      {
        h: "Prevent the problem next term",
        list: [
          "Print clear payment instructions, Paybill number and “account number = admission number”, on the fee statement and the school notice board.",
          "Offer a family code so parents with several children can pay once.",
          "Keep guardian phone numbers up to date at admission and at the start of every term.",
        ],
      },
      {
        h: "How Shulife helps",
        p: [
          "Shulife does this routine automatically as each payment arrives: it cleans the reference, checks admission numbers, family codes, guardian phones and phones it has learned, splits family payments by your rule and sends the receipt. Only the payments it isn’t sure about reach your review queue, with the three most likely families and the reasons.",
        ],
      },
    ],
  },
  {
    slug: "school-fee-statement-template",
    title: "What a good school fee statement should include",
    audience: "Bursars",
    summary: "The parts of a clear, itemised fee statement that parents trust, and that cut down on “what is this charge?” questions.",
    photo: "classroom",
    alt: "A teacher with happy pupils in a classroom",
    readMins: 5,
    sections: [
      {
        h: "Why statements matter",
        p: [
          "A fee statement is often the only document a parent sees that explains what they owe and why. When it is clear and itemised, parents pay with confidence. When it isn’t, the front office fields the questions.",
        ],
      },
      {
        h: "The essentials",
        list: [
          "The school’s name and crest, the term and the date the statement was produced.",
          "The learner’s name, admission number, grade and stream.",
          "Balance brought forward from last term, on its own line.",
          "Each fee item for this term, tuition, boarding, lunch, transport and so on, with optional items clearly marked.",
          "Any discounts, bursaries or sponsor contributions, shown as separate lines.",
          "Every payment received, with its date and receipt number.",
          "The balance now due, and the date it is due.",
          "How to pay: the Paybill number, the account number to use and any bank details.",
        ],
      },
      {
        h: "For families with several children",
        p: [
          "Give each child their own statement, and add a short family summary showing every child’s balance and one total. Parents with several children in the school will thank you.",
        ],
      },
      {
        h: "Make it verifiable",
        p: [
          "Parents increasingly need proof of fees paid for employers, sponsors or loans. A reference number or QR code that anyone can check against the school’s records makes your statements and receipts far more useful, and harder to fake.",
        ],
      },
      {
        h: "How Shulife helps",
        p: [
          "Shulife produces itemised statements per child and per family every term, with balance brought forward, optional items marked and your payment instructions, and parents can get the latest one any time by sending STATEMENT or TAARIFA on WhatsApp.",
        ],
      },
    ],
  },
  {
    slug: "collect-fees-without-sending-children-home",
    title: "How to collect school fees without sending children home",
    audience: "Directors",
    summary: "A kinder, more effective approach to outstanding fees that protects your school’s reputation and your learners’ dignity.",
    photo: "director",
    alt: "A school director walking with smiling students",
    readMins: 6,
    sections: [
      {
        h: "The cost of the gate conversation",
        p: [
          "Sending children home over fees is stressful for families, hurts learners who have done nothing wrong and is noticed by every parent at the gate. It also rarely brings money in faster than a clear, private conversation with the parent would.",
        ],
      },
      {
        h: "Talk to parents first, privately",
        list: [
          "Publish fee statements before the term starts, with a gentle “pay early” note.",
          "Send a friendly reminder before opening day, and on the due date.",
          "A week after the due date, follow up politely and offer an instalment plan.",
          "Before exams or trips, contact families who haven’t cleared, privately, with clear options: pay, agree a plan, or talk to the bursar.",
          "Never send reminders late at night, and stop the moment a family has paid.",
        ],
      },
      {
        h: "Make paying easy",
        p: [
          "Most late payments are not refusals, they are families managing cash flow. Payment plans agreed in advance, with a reminder before each instalment, turn an uncomfortable conversation into a routine one. Standing orders such as M-PESA Ratiba make it automatic.",
        ],
      },
      {
        h: "Keep amounts private",
        p: [
          "Teachers need to know whether a learner is cleared for an exam or trip, not how much a family owes. Share status lists, never balances, and never with learners or other parents.",
        ],
      },
      {
        h: "How Shulife helps",
        p: [
          "Shulife’s clearance feature sends families a private, polite message a week before an event, accepts plans by a one-time code and gives teachers a list that shows only Cleared, On plan, Not cleared or Overridden. Directors see who is on track without anyone being sent home.",
        ],
      },
    ],
  },
];
