import { route, body, bad, forbidden } from "@/lib/api";
import { db, q } from "@/lib/db";
import { entryAccess } from "@/lib/perms";
import { loadStructure, variantsOf } from "@/lib/structure";
import { audit } from "@/lib/audit";

// The type of a submission where the subpathway offers more than one rubric (poetry: Written or Recital). The
// evaluator (or the coordinator entering the scores) looks at the submission first and picks it; that variant's
// rubric is then used in every round. It can be changed only while nobody has scored the artwork yet.
export const POST = route(["evaluator", "coordinator", "admin"], async ({ session, params, request }) => {
  const b = await body(request);
  const e = await q(db().from("nae_entries").select("*").eq("code", decodeURIComponent(params.code)).maybeSingle()); if (!e) throw bad("Artwork not found.");
  if ((await entryAccess(session, e)) !== "full") throw forbidden("You can't change this artwork.");
  const S = await loadStructure();
  const vs = variantsOf(S, e.pathway_code, e.sub_code);
  const v = vs.find(x => x.key === b.variant); if (!v) throw bad("Choose one of the types listed.");
  if (e.rubric_variant === v.key) return { ok: true, note: `${v.label} is already chosen.` };
  // any score (draft or saved, any round) was given with the current type's rubric
  const scored = await q(db().from("nae_scores").select("id").eq("entry_id", e.id).limit(1));
  if (e.rubric_variant && scored.length) throw bad("Scoring has started with the current type, so it can no longer be changed.");
  await q(db().from("nae_entries").update({ rubric_variant: v.key, updated_at: new Date().toISOString() }).eq("id", e.id));
  await audit(session, `Submission type set: ${v.label}`, "entry", e.id, e.code);
  return { ok: true, note: `${v.label}: its rubric is used for this artwork.` };
});
