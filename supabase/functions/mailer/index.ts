// Teachmeet — fonction serveur "mailer" (Supabase Edge Function, Deno).
// Envoie : confirmations et annulations de rendez-vous, rappels la veille.
// Variables à définir (Edge Functions > Secrets) :
//   BREVO_API_KEY    clé API Brevo (gratuit : 300 mails / jour)
//   MAIL_FROM        adresse d'expéditeur validée dans Brevo
//   MAIL_FROM_NAME   nom affiché (ex. "École des Tilleuls")
//   APP_URL          adresse du site (ex. https://teachmeet.netlify.app)
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);
const BREVO = Deno.env.get("BREVO_API_KEY") ?? "";
const FROM = Deno.env.get("MAIL_FROM") ?? "";
const FROM_NAME = Deno.env.get("MAIL_FROM_NAME") ?? "Teachmeet";
const APP_URL = Deno.env.get("APP_URL") ?? "";
const TZ = "Europe/Paris";

type Slot = { id: string; teacher_id: string; student_id: string | null; starts_at: string; ends_at: string; location: string | null };

const fmtDay = (d: string) => new Date(d).toLocaleDateString("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const fmtTime = (d: string) => new Date(d).toLocaleTimeString("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const icsDate = (d: string) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

function ics(slot: Slot, title: string, desc: string, cancel = false) {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Teachmeet//FR", "CALSCALE:GREGORIAN",
    `METHOD:${cancel ? "CANCEL" : "PUBLISH"}`, "BEGIN:VEVENT",
    `UID:${slot.id}@teachmeet`, `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(slot.starts_at)}`, `DTEND:${icsDate(slot.ends_at)}`,
    `SUMMARY:${icsText(title)}`, `DESCRIPTION:${icsText(desc)}`,
    slot.location ? `LOCATION:${icsText(slot.location)}` : "",
    `STATUS:${cancel ? "CANCELLED" : "CONFIRMED"}`, `SEQUENCE:${cancel ? 1 : 0}`,
    ...(cancel ? [] : ["BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", `DESCRIPTION:${icsText(title)}`, "END:VALARM"]),
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean);
  return btoa(unescape(encodeURIComponent(lines.join("\r\n"))));
}

function layout(title: string, body: string, replyHint = false) {
  return `<!doctype html><html><body style="margin:0;background:#FFF8E7;font-family:Arial,sans-serif;color:#2B2D42">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="background:#4D96FF;color:#fff;border-radius:18px 18px 0 0;padding:18px 24px;font-size:22px;font-weight:bold">🍎 Teachmeet</div>
    <div style="background:#fff;border-radius:0 0 18px 18px;padding:24px;border:3px solid #FFC93C;border-top:0">
      <h2 style="margin-top:0;color:#FF6B6B">${title}</h2>${body}
      ${APP_URL ? `<p style="margin-top:24px"><a href="${APP_URL}" style="background:#6BCB77;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Ouvrir Teachmeet</a></p>` : ""}
    </div>
    <p style="font-size:12px;color:#777;text-align:center">${replyHint ? "Mail envoyé automatiquement. Vous pouvez y répondre : votre message arrivera directement à l'enseignant(e)." : 'Mail envoyé automatiquement par Teachmeet.'}</p>
  </div></body></html>`;
}

type Reply = { email: string; name?: string } | undefined

let failures = 0;

async function send(to: string[], subject: string, html: string, attachment?: { name: string; content: string }, replyTo?: Reply) {
  if (!to.length) return;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": BREVO, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: FROM, name: FROM_NAME },
      to: to.map((email) => ({ email })),
      subject, htmlContent: html,
      ...(attachment ? { attachment: [attachment] } : {}),
      ...(replyTo?.email ? { replyTo } : {}),
    }),
  });
  if (!res.ok) { failures++; console.error("Brevo", res.status, await res.text()); }
}

async function context(slot: Slot) {
  const [{ data: teacher }, { data: student }] = await Promise.all([
    db.from("teachers").select("display_name,email,school").eq("id", slot.teacher_id).maybeSingle(),
    slot.student_id
      ? db.from("students").select("first_name,last_name,class_name,parent_emails").eq("id", slot.student_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  return { teacher, student };
}

function details(slot: Slot, teacherName: string, child: string) {
  return `<p style="font-size:16px;background:#FFF3C4;border-radius:12px;padding:14px">
    📅 <b>${esc(fmtDay(slot.starts_at))}</b><br>🕒 de <b>${fmtTime(slot.starts_at)}</b> à <b>${fmtTime(slot.ends_at)}</b><br>
    👩‍🏫 ${esc(teacherName)}<br>🧒 ${esc(child)}${slot.location ? `<br>📍 ${esc(slot.location)}` : ""}</p>`;
}

async function handleInvites(events: { id: number; teacher_id: string; student_id: string | null }[]) {
  // Un seul mail par adresse et par enseignant, même pour une fratrie.
  const byTeacher = new Map<string, string[]>();
  for (const ev of events) if (ev.student_id) byTeacher.set(ev.teacher_id, [...(byTeacher.get(ev.teacher_id) ?? []), ev.student_id]);
  for (const [teacherId, ids] of byTeacher) {
    const before = failures;
    await inviteTeacher(teacherId, ids);
    if (failures > before) await retryLater(events.filter((e) => e.teacher_id === teacherId).map((e) => e.id));
  }
}

// En cas d'échec d'envoi (Brevo indisponible, mauvaise clé…), on remet le mail en file : il repartira au prochain passage.
async function retryLater(ids: number[]) {
  if (ids.length) await db.from("outbox").update({ sent_at: null }).in("id", ids);
}

async function inviteTeacher(teacherId: string, ids: string[]) {
  {
    const { data: teacher } = await db.from("teachers").select("display_name,email,school").eq("id", teacherId).maybeSingle();
    const { data: kids } = await db.from("students").select("first_name,parent_emails").in("id", ids);
    if (!teacher || !kids) return;
    const byEmail = new Map<string, string[]>();
    for (const k of kids) for (const e of k.parent_emails as string[]) byEmail.set(e, [...(byEmail.get(e) ?? []), k.first_name]);
    const link = APP_URL ? `${APP_URL.replace(/\/$/, "")}/#/parent/connexion` : "";
    for (const [email, names] of byEmail) {
      const who = names.length > 1 ? names.slice(0, -1).join(", ") + " et " + names[names.length - 1] : names[0];
      await send([email], `📅 Rendez-vous avec ${teacher.display_name} : choisissez votre créneau`,
        layout(`Prenons rendez-vous pour ${esc(who)} !`, `<p>Bonjour,</p>
        <p>${esc(teacher.display_name)}${teacher.school ? ` (${esc(teacher.school)})` : ""} vous propose un rendez-vous pour parler de ${esc(who)}. Choisissez le créneau qui vous convient en quelques clics :</p>
        <ol style="font-size:16px;line-height:1.7">
          <li>Ouvrez le site${link ? ` : <a href="${link}">${esc(link)}</a>` : ""}</li>
          <li>Cliquez sur « Je suis parent » et saisissez cette adresse : <b>${esc(email)}</b></li>
          <li>Recopiez le code à 6 chiffres reçu par mail, puis choisissez votre créneau.</li>
        </ol>
        <p>Pas de mot de passe à créer. Vous recevrez une confirmation, puis un rappel la veille du rendez-vous.</p>`, true),
        undefined, { email: teacher.email, name: teacher.display_name });
    }
  }
}

async function handleOutbox() {
  let total = 0;
  for (let round = 0; round < 10; round++) {
  const { data, error } = await db.rpc("claim_outbox");
  if (error) throw error;
  if (!data?.length) break;
  total += data.length;
  await handleInvites(data.filter((ev: { kind: string }) => ev.kind === "invite"));
  for (const ev of data.filter((ev: { kind: string }) => ev.kind !== "invite")) {
    const before = failures;
    await handleEvent(ev);
    if (failures > before) await retryLater([ev.id]);
  }
  if (failures) break; // on ne réessaie pas en boucle : prochain passage dans 10 minutes
  }
  return total;
}

// deno-lint-ignore no-explicit-any
async function handleEvent(ev: any) {
  {
    const slot: Slot = { id: ev.slot_id, teacher_id: ev.teacher_id, student_id: ev.student_id, starts_at: ev.starts_at, ends_at: ev.ends_at, location: ev.location };
    const { teacher, student } = await context(slot);
    if (!teacher || !student) return;
    const child = `${student.first_name} ${student.last_name}`;
    const title = `RDV ${teacher.display_name} – ${child}`;
    const info = details(slot, teacher.display_name, child);
    const file = `rendez-vous-${slot.starts_at.slice(0, 10)}.ics`;
    const replyTeacher: Reply = { email: teacher.email, name: teacher.display_name };
    if (ev.kind === "booked") {
      await send(student.parent_emails, `✅ Rendez-vous confirmé le ${fmtDay(slot.starts_at)}`,
        layout("Votre rendez-vous est confirmé !", `<p>Bonjour,</p><p>Votre rendez-vous avec l'enseignant(e) de ${esc(student.first_name)} est bien enregistré${ev.actor === "teacher" ? " (posé par l'enseignant(e))" : ""} :</p>${info}
        <p>Ouvrez le fichier joint pour l'ajouter à l'agenda de votre téléphone. Vous recevrez un rappel la veille.</p>`, true),
        { name: file, content: ics(slot, title, `Rendez-vous parent-enseignant pour ${child}`) }, replyTeacher);
      if (ev.actor !== "teacher") {
        await send([teacher.email], `📌 Nouveau rendez-vous : ${child}`,
          layout("Un parent a réservé un créneau", info),
          { name: file, content: ics(slot, title, `Rendez-vous avec les parents de ${child}`) });
      }
    } else {
      const byTeacher = ev.actor === "teacher";
      await send(student.parent_emails, `❌ Rendez-vous annulé`,
        layout("Rendez-vous annulé", `<p>Bonjour,</p><p>${byTeacher ? "L'enseignant(e) a annulé ce rendez-vous" : "Votre annulation est bien prise en compte"} :</p>${info}
        <p>Vous pouvez choisir un autre créneau sur Teachmeet.</p>`, true),
        { name: file, content: ics(slot, title, "Annulé", true) }, replyTeacher);
      if (!byTeacher) {
        await send([teacher.email], `↩️ Rendez-vous annulé : ${child}`,
          layout("Un parent a annulé son rendez-vous", `${info}<p>Le créneau est de nouveau libre.</p>`),
          { name: file, content: ics(slot, title, "Annulé", true) });
      }
    }
  }
}

async function handleReminders() {
  const { data, error } = await db.rpc("claim_reminders");
  if (error) throw error;
  for (const slot of (data ?? []) as Slot[]) {
    const { teacher, student } = await context(slot);
    if (!teacher || !student) continue;
    const before = failures;
    const child = `${student.first_name} ${student.last_name}`;
    const info = details(slot, teacher.display_name, child);
    await send(student.parent_emails, `⏰ Rappel : rendez-vous ${fmtDay(slot.starts_at)} à ${fmtTime(slot.starts_at)}`,
      layout("Petit rappel 🔔", `<p>Bonjour,</p><p>Nous vous rappelons votre rendez-vous :</p>${info}<p>Un empêchement ? Pensez à annuler sur Teachmeet pour libérer le créneau.</p>`, true), undefined, { email: teacher.email, name: teacher.display_name });
    await send([teacher.email], `⏰ Rappel : RDV avec les parents de ${child}`, layout("Rappel de rendez-vous", info));
    if (failures > before) await db.from("slots").update({ reminder_sent: false }).eq("id", slot.id);
  }
  return data?.length ?? 0;
}

Deno.serve(async () => {
  failures = 0;
  if (!BREVO || !FROM) return new Response("BREVO_API_KEY / MAIL_FROM manquants", { status: 500 });
  try {
    const sent = await handleOutbox();
    const reminders = await handleReminders();
    return Response.json({ ok: failures === 0, sent, reminders, failures }, { status: failures ? 502 : 200 });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false, error: String(e) }, { status: 500 });
  }
});
