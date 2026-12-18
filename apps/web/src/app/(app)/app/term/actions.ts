"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { startNextTerm } from "@shulife/db";
import { invalidate, withDb, writeStep } from "@/lib/db";
import { actorId, getSession } from "@/lib/session";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const fail = (message: string): never => redirect(`/app/term/?error=${encodeURIComponent(message)}`);

/** Close the open term and open the next one. Director only; runs under the school lock. */
export async function startNextTermAction(f: FormData) {
  const session = await getSession();
  if (session.role !== "director") fail("Only the director can close a term.");
  if (text(f, "confirm") !== "yes") fail("Tick the box to confirm you want to close the term.");
  const input = {
    year: Number(text(f, "year")),
    number: Number(text(f, "number")),
    opens: text(f, "opens"),
    closes: text(f, "closes"),
    due: text(f, "due"),
    promote: text(f, "promote") === "yes",
    upliftPct: Number(text(f, "uplift") || 0),
  };
  let done = "";
  try {
    await writeStep(async (s) => {
      try {
        const r = await withDb((c) => startNextTerm(c, s.org.id, actorId(session), input));
        if (!r) throw new Error("The database isn’t connected.");
        done = `done=${encodeURIComponent(r.name)}&enrolled=${r.enrolled}&promoted=${r.promoted}&graduated=${r.graduated}`;
      } finally {
        invalidate(s.org.id);
      }
    }, session.orgId);
  } catch (e) {
    fail((e as Error).message);
  }
  revalidatePath("/app", "layout");
  redirect(`/app/term/?${done}`);
}
