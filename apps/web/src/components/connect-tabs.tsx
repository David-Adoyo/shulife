"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { Button } from "./ui";

type Tab = { id: string; label: string; title: string; body: string; points: string[]; chat: ReactNode };

const Bubble = ({ from, children, time }: { from: "me" | "them"; children: ReactNode; time: string }) => (
  <div className={`flex ${from === "me" ? "justify-end" : "justify-start"}`}>
    <div
      className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[0.82rem] leading-snug shadow-sm ${
        from === "me" ? "rounded-br-md bg-[#d9fdd3] text-ink-900" : "rounded-bl-md bg-white text-ink-900"
      }`}
    >
      {children}
      <span className="mt-1 block text-right text-[0.62rem] text-ink-400">{time}</span>
    </div>
  </div>
);

const tabs: Tab[] = [
  {
    id: "notices",
    label: "Notices",
    title: "Notices that go to one class, not the whole school",
    body: "Send to Grade 4 East, one bus route or just the boarders. Parents read it on their family page in English or Kiswahili, tap “I have read this” or answer your question, and you see who hasn’t opened it yet.",
    points: ["Choose by campus, grade, class, route or boarding", "Read and confirmed counts for each notice", "Urgent notices go to the top of the parent’s page"],
    chat: (
      <>
        <Bubble from="them" time="10:30">
          <b>Grade 4 East: science trip</b>
          <br />
          Our class visits the Nairobi National Museum on Friday 12 Feb. Will Amani attend?
          <br />
          <span className="text-navy-700 underline">Answer on your family page</span>
        </Bubble>
        <Bubble from="me" time="10:41">
          Yes, she will attend ✔
        </Bubble>
      </>
    ),
  },
  {
    id: "results",
    label: "Results",
    title: "Results parents can trust, once the head has approved them",
    body: "Teachers enter marks, the head approves and publishes. Each parent sees their own child’s marks, band and the teacher’s comment, with attendance alongside. Nobody else’s child, ever.",
    points: ["Published only after approval", "Corrections keep the old mark on record", "Results sheets you upload reach each family as their own row"],
    chat: (
      <>
        <Bubble from="them" time="16:05">
          <b>Amani · Grade 4 East · End of term</b>
          <br />
          Mathematics: 78 · EE
          <br />
          English: 71 · ME
          <br />
          Kiswahili: 74 · ME
          <br />
          Attendance: 58 of 60 days
          <br />
          <i>“Amani works carefully and helps others.”</i>
        </Bubble>
        <Bubble from="me" time="16:20">
          Thank you teacher, we are proud of her
        </Bubble>
      </>
    ),
  },
  {
    id: "calendar",
    label: "Calendar",
    title: "Dates that concern your children, with one-tap replies",
    body: "Exams, meetings, trips and closures go only to the families they concern. Parents reply Yes, No or Maybe, and the school sees the numbers straight away.",
    points: ["Shown in Nairobi time", "Replies counted for the organiser", "Questions go to the school, not to a group chat"],
    chat: (
      <>
        <Bubble from="them" time="09:00">
          <b>Parents’ meeting · Grade 4</b>
          <br />
          Saturday 20 Feb, 10:00 in the school hall. Are you coming?
          <br />
          <span className="text-navy-700 underline">Yes · No · Maybe</span>
        </Bubble>
        <Bubble from="me" time="09:12">
          Yes, both of us
        </Bubble>
      </>
    ),
  },
  {
    id: "receipts",
    label: "Receipts",
    title: "A receipt for every payment, sent within seconds",
    body: "Each receipt has a number, the amount for each child, and a PDF with a QR code that a sponsor or employer can check. If there’s ever a question about a payment, the parent has the paperwork.",
    points: ["Sent by WhatsApp, or SMS if the parent isn’t on WhatsApp", "Broken down by child and fee item", "Checkable by QR code"],
    chat: (
      <>
        <Bubble from="them" time="08:14">
          <b>Mlima Academy</b>
          <br />
          Receipt RCT-RUI-2027-000456
          <br />
          We have received <b>KSh 45,000</b>. Thank you!
          <br />• Amani: KSh 21,000
          <br />• Zawadi: KSh 13,500
          <br />• Baraka: KSh 10,500
          <br />
          <span className="text-navy-700 underline">View receipt (PDF)</span>
        </Bubble>
        <Bubble from="me" time="08:15">
          Asante sana 🙏
        </Bubble>
      </>
    ),
  },
  {
    id: "balance",
    label: "Balance on WhatsApp",
    title: "Parents can ask for their balance at 9pm",
    body: "They send BALANCE or SALIO on WhatsApp and get each child’s balance with a link to pay. Only phone numbers registered to the family get an answer.",
    points: ["English or Kiswahili", "No app or login", "Fewer calls to the front office"],
    chat: (
      <>
        <Bubble from="me" time="19:02">
          SALIO
        </Bubble>
        <Bubble from="them" time="19:02">
          Habari Bi. Otieno,
          <br />
          Salio la familia, Muhula 1 2027:
          <br />• Amani: KSh 7,000
          <br />• Zawadi: KSh 4,500
          <br />• Baraka: KSh 3,500
          <br />
          <b>Jumla: KSh 15,000</b>
          <br />
          <span className="text-navy-700 underline">Lipa sasa kwa M-Pesa</span>
        </Bubble>
      </>
    ),
  },
];

export function ConnectTabs() {
  const [active, setActive] = useState(tabs[0].id);
  const t = tabs.find((x) => x.id === active)!;

  return (
    <div>
      <div role="tablist" aria-label="Parent features" className="no-scrollbar -mx-5 mb-12 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        {tabs.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={x.id === active}
            onClick={() => setActive(x.id)}
            className={`h-12 shrink-0 rounded-full px-6 font-semibold transition ${
              x.id === active ? "bg-gold-400 text-navy-950" : "bg-navy-800 text-cream-100 hover:bg-navy-700"
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>

      <div key={t.id} role="tabpanel" className="grid items-center gap-12 lg:grid-cols-2">
        <div>
          <h3 className="font-display text-4xl leading-tight text-cream-50 sm:text-5xl">{t.title}</h3>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-cream-100/80">{t.body}</p>
          <ul className="mt-8 space-y-3">
            {t.points.map((p) => (
              <li key={p} className="flex items-center gap-3 text-cream-50">
                <Icon.Check className="size-4 shrink-0 text-gold-300" strokeWidth={2.4} />
                {p}
              </li>
            ))}
          </ul>
          <div className="mt-10">
            <Button href="/for-parents/" variant="outline-cream" arrow>
              Parent help
            </Button>
          </div>
        </div>

        <div className="relative mx-auto">
          <div className="relative w-[290px] rounded-[2.6rem] bg-navy-950 p-3 shadow-lift ring-1 ring-cream-50/10 sm:w-[320px]">
            <div className="overflow-hidden rounded-[2rem] bg-[#efe7dc]">
              <div className="flex items-center gap-3 bg-[#0f5b4f] px-4 pb-3 pt-6 text-white">
                <span className="inline-flex size-9 items-center justify-center rounded-full bg-cream-50 font-display text-navy-900">M</span>
                <div>
                  <p className="text-sm font-semibold">Mlima Academy</p>
                  <p className="text-[0.7rem] opacity-80">Business account</p>
                </div>
              </div>
              <div className="flex min-h-[380px] flex-col justify-end gap-3 p-3">{t.chat}</div>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-10 text-xs text-cream-100/50">Example messages from a fictional demo school.</p>
    </div>
  );
}
