/**
 * Site-wide settings. Values that are not yet confirmed stay `null` and map to a
 * {{PLACEHOLDER}} in the masterplan register (§19). The UI hides anything that is
 * still null instead of showing an invented value.
 */
export const site = {
  name: "Shulife",
  tagline: "One connection between your school and every family",
  description:
    "Shulife connects Kenyan schools with the families they serve: notices and replies, the school calendar, approved results and attendance, private documents for each learner, and fee statements matched to the right child. In English and Kiswahili.",
  domain: "shulife.co.ke" as string | null,
  supportPhone: null as string | null, // {{SUPPORT_PHONE}}
  supportEmail: "support@shulife.co.ke" as string | null, // {{SUPPORT_EMAIL}}
  supportWhatsapp: null as string | null, // {{SUPPORT_WHATSAPP}}
  odpcRegNo: null as string | null, // {{ODPC_REG_NO}}
  pricePerLearnerTerm: 150 as number | null, // {{PRICE_PER_LEARNER_TERM}} in KES
  bookingUrl: null as string | null, // {{BOOKING_URL}}
  demoVideoUrl: null as string | null, // {{DEMO_VIDEO_URL}}
  swReviewDone: false, // {{SW_REVIEW_DONE}}: Kiswahili copy reviewed by a native speaker
};

export function formatKes(amount: number) {
  return `KSh ${Math.round(amount).toLocaleString("en-KE")}`;
}
