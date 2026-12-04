import { ZodError, z } from "zod";
import type { ProviderProfile } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { HttpError, handle, ok, readJson } from "@/lib/http";
import { localeOfRequest } from "@/i18n/config";
import { msg } from "@/i18n/dictionary";
import { translateRendered } from "@/i18n/rendered";
import { CITIES, LANGUAGES } from "@/lib/constants";
import { slugify } from "@/lib/format";
import { logAudit } from "@/lib/audit";
import { notifyProfileSubmitted } from "@/lib/notify";
import { invalidatePublicListing } from "@/lib/publicCache";
import { findCategory, findSubcategory } from "@/lib/catalog";
import { MAX_FAQ, MAX_QUESTIONS, faqSchema, questionsSchema, readQa } from "@/lib/serviceDetails";
import { LINK_RULE, NO_CONTACTS_RULE, hasContacts, hasPersonLink, noContacts, personLinks } from "@/lib/contacts";

const httpsUrl = z
  .string()
  .trim()
  .max(2048, "Havola juda uzun")
  .url("Havolani toʻgʻri kiriting")
  .refine((u) => u.startsWith("https://"), "Havola https:// bilan boshlanishi kerak");
const optionalUrl = z.preprocess((v) => (v === "" || v == null ? undefined : v), httpsUrl.optional());

const step1 = z.object({
  headline: z.string().trim().min(10, "Kamida 10 ta belgi yozing").max(100, "100 ta belgidan oshmasin").refine(noContacts, NO_CONTACTS_RULE),
  // Optional: a creator may leave it empty (an empty string is stored).
  bio: z.string().trim().max(2000).refine(noContacts, NO_CONTACTS_RULE),
  categoryId: z.string().min(1, "Yoʻnalishni tanlang"),
});
const step2 = z.object({
  city: z.enum(CITIES, { errorMap: () => ({ message: "Shaharni tanlang" }) }),
  district: z.string().trim().max(60).refine(noContacts, NO_CONTACTS_RULE).optional(),
  equipment: z.string().trim().max(200).refine(noContacts, NO_CONTACTS_RULE).optional(),
  languages: z.array(z.enum(LANGUAGES)).min(1, "Kamida bitta tilni tanlang"),
});
const step3 = z.object({
  services: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().trim().min(3, "Nomini kiriting").max(80).refine(noContacts, NO_CONTACTS_RULE),
        description: z.string().trim().min(10, "Nimalar kirishini yozing (kamida 10 ta belgi)").max(500).refine(noContacts, NO_CONTACTS_RULE),
        price: z.number({ required_error: "Narxni kiriting", invalid_type_error: "Narxni kiriting" }).int().min(20000, "Eng kam narx — 20 000 soʻm").max(50_000_000),
        deliveryDays: z.number({ required_error: "Kunlar sonini kiriting", invalid_type_error: "Kunlar sonini kiriting" }).int().min(1, "Kamida 1 kun").max(60),
        revisions: z.number({ required_error: "Tuzatishlar sonini kiriting", invalid_type_error: "Tuzatishlar sonini kiriting" }).int().min(0).max(10),
        // Optional extras. A request without them leaves none (the editor always sends them).
        subcategory: z.preprocess((v) => (v === "" || v == null ? null : v), z.string().max(60).nullable()),
        questions: questionsSchema.default([]),
        faq: faqSchema.default([]),
      }),
    )
    .min(1, "Kamida bitta paket qoʻshing")
    .max(6, "Koʻpi bilan 6 ta paket qoʻshishingiz mumkin"),
});
const step4 = z.object({
  items: z
    .array(
      z
        .object({ title: z.string().trim().min(2, "Nomini kiriting").max(80).refine(noContacts, NO_CONTACTS_RULE), videoUrl: optionalUrl, imageUrl: optionalUrl })
        .refine((i) => i.videoUrl || i.imageUrl, { message: "Video yoki rasm havolasini qoʻshing", path: ["videoUrl"] }),
    )
    .max(8, "Koʻpi bilan 8 ta ish qoʻshishingiz mumkin"),
});
// `draft: true` saves everything typed so far in one go, with only the limits that protect the database (lengths, ranges, https links):
// an empty or half-written field is fine here and is checked again when the profile is sent for review (see `incomplete`).
const body = z.object({ step: z.number().int().min(1).max(5), draft: z.boolean().optional(), data: z.unknown().optional() });
const draftData = z.object({
  headline: z.string().trim().max(100, "100 ta belgidan oshmasin"),
  bio: z.string().trim().max(2000),
  categoryId: z.string(),
  city: z.enum(CITIES, { errorMap: () => ({ message: "Shaharni tanlang" }) }),
  district: z.string().trim().max(60).optional(),
  equipment: z.string().trim().max(200).optional(),
  languages: z.array(z.enum(LANGUAGES)),
  services: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().trim().max(80),
        description: z.string().trim().max(500),
        price: z.number().int().min(0).max(50_000_000).optional(),
        deliveryDays: z.number().int().min(1, "Kamida 1 kun").max(60).optional(),
        revisions: z.number().int().min(0).max(10).optional(),
        subcategory: z.preprocess((v) => (v === "" || v == null ? null : v), z.string().max(60).nullable()),
        questions: z.array(z.string().trim().max(200, "Savol 200 ta belgidan oshmasin")).max(MAX_QUESTIONS, "Koʻpi bilan 5 ta savol qoʻshishingiz mumkin").default([]),
        faq: z
          .array(z.object({ question: z.string().trim().max(200, "Savol 200 ta belgidan oshmasin"), answer: z.string().trim().max(600, "Javob 600 ta belgidan oshmasin") }))
          .max(MAX_FAQ, "Koʻpi bilan 5 ta savol-javob qoʻshishingiz mumkin")
          .default([]),
      }),
    )
    .max(6, "Koʻpi bilan 6 ta paket qoʻshishingiz mumkin"),
  items: z
    .array(z.object({ title: z.string().trim().max(80), videoUrl: optionalUrl, imageUrl: optionalUrl }))
    .max(8, "Koʻpi bilan 8 ta ish qoʻshishingiz mumkin"),
});

async function uniqueSlug(name: string) {
  const base = slugify(name);
  for (let i = 0; i < 5; i++) {
    const slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    if (!(await prisma.providerProfile.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  throw new HttpError(500, "Profil manzilini yaratib boʻlmadi. Qayta urinib koʻring.");
}

async function summary(userId: string) {
  const p = await prisma.providerProfile.findUniqueOrThrow({
    where: { userId },
    include: {
      services: { where: { isActive: true }, orderBy: { id: "asc" } }, // ids are time-ordered; Service has no createdAt column
      portfolio: { orderBy: { sortOrder: "asc" } },
    },
  });
  return {
    slug: p.slug,
    status: p.status,
    wizardStep: p.wizardStep,
    services: p.services.map((s) => ({
      id: s.id, title: s.title, description: s.description, price: s.price, deliveryDays: s.deliveryDays, revisions: s.revisions,
      subcategory: s.subcategory, questions: s.questions, faq: readQa(s.faq),
    })),
    portfolio: p.portfolio.map((i) => ({ title: i.title, videoUrl: i.videoUrl, imageUrl: i.imageUrl })),
  };
}

type DraftInput = z.infer<typeof draftData>;
const emptyService = (s: DraftInput["services"][number]) => !s.title && !s.description && !s.price && !s.questions.length && !s.faq.length;
const emptyItem = (i: DraftInput["items"][number]) => !i.title && !i.videoUrl && !i.imageUrl;

/**
 * Saves everything the creator has typed so far, whatever is missing. Only a profile still in DRAFT comes here (a profile that is
 * already sent or live is edited step by step, with the full rules). A new profile needs the direction, because that is the one
 * thing the database cannot leave empty. Returns each package's id in the order it was sent (null for an empty row that was
 * not kept), so the page can tell which row is which.
 */
async function saveDraft(user: { id: string; name: string }, profile: ProviderProfile | null, step: number, input: DraftInput) {
  if (!profile && !input.categoryId) throw new HttpError(400, "Qoralamani saqlash uchun avval 1-qadamda yoʻnalishni tanlang.");
  const categoryId = input.categoryId || profile!.categoryId;
  const category = await prisma.category.findUnique({ where: { id: categoryId }, select: { slug: true } });
  if (!category) throw new HttpError(400, "Bunday yoʻnalish mavjud emas.");
  const slug = profile ? null : await uniqueSlug(user.name);

  return prisma.$transaction(async (tx) => {
    const fields = {
      headline: input.headline, bio: input.bio, categoryId, city: input.city, district: input.district || null,
      equipment: input.equipment || null, languages: input.languages,
    };
    const saved = profile
      ? await tx.providerProfile.update({ where: { id: profile.id }, data: { ...fields, wizardStep: Math.max(profile.wizardStep, step) } })
      : await tx.providerProfile.create({ data: { ...fields, userId: user.id, slug: slug!, startingPrice: 0, wizardStep: step } });
    const profileId = saved.id;

    const existing = await tx.service.findMany({ where: { profileId }, select: { id: true, _count: { select: { orders: true } } } });
    const own = new Set(existing.map((e) => e.id));
    const kept = input.services.filter((s) => !emptyService(s));
    for (const s of kept) {
      if (s.id && !own.has(s.id)) throw new HttpError(400, "Paketlardan biri sizning profilingizga tegishli emas.");
    }
    const keep = new Set(kept.flatMap((s) => (s.id ? [s.id] : [])));
    for (const e of existing) {
      if (keep.has(e.id)) continue;
      // Packages that already have orders are hidden, not deleted, so order history stays intact.
      if (e._count.orders > 0) await tx.service.update({ where: { id: e.id }, data: { isActive: false } });
      else await tx.service.delete({ where: { id: e.id } });
    }
    const serviceIds: (string | null)[] = [];
    for (const s of input.services) {
      if (emptyService(s)) { serviceIds.push(null); continue; }
      const data = {
        title: s.title, description: s.description, price: s.price ?? 0, deliveryDays: s.deliveryDays ?? 3, revisions: s.revisions ?? 1, isActive: true,
        // A subdirection of another direction is not kept.
        subcategory: s.subcategory && findSubcategory(s.subcategory)?.category.slug === category.slug ? s.subcategory : null,
        questions: s.questions.filter(Boolean), faq: s.faq.filter((f) => f.question || f.answer),
      };
      if (s.id) { await tx.service.update({ where: { id: s.id }, data }); serviceIds.push(s.id); }
      else serviceIds.push((await tx.service.create({ data: { ...data, profileId }, select: { id: true } })).id);
    }
    const prices = kept.map((s) => s.price ?? 0).filter((n) => n > 0);
    await tx.providerProfile.update({ where: { id: profileId }, data: { startingPrice: prices.length ? Math.min(...prices) : 0 } });

    await tx.portfolioItem.deleteMany({ where: { profileId } });
    await tx.portfolioItem.createMany({
      data: input.items.filter((i) => !emptyItem(i)).map((i, idx) => ({ profileId, title: i.title, videoUrl: i.videoUrl ?? null, imageUrl: i.imageUrl ?? null, sortOrder: idx })),
    });
    return { serviceIds };
  });
}

/**
 * What is still missing before a profile can go to the admin. Reads what is stored, with the full rules of every step, because a
 * draft may have been saved with gaps. Each sentence says which step to go back to. A draft may also hold a contact; the profile
 * is public, so every step is checked for one here.
 */
async function incomplete(profileId: string): Promise<string[]> {
  const p = await prisma.providerProfile.findUniqueOrThrow({
    where: { id: profileId },
    include: { services: { where: { isActive: true } }, portfolio: true },
  });
  const dirty = (...texts: (string | null)[]) => texts.some((text) => !!text && hasContacts(text));
  const problems: string[] = [];
  if (dirty(p.headline, p.bio)) problems.push("Telefon, karta, Telegram nomi yoki emailni oʻchiring (1-qadam).");
  else if (!step1.safeParse({ headline: p.headline, bio: p.bio, categoryId: p.categoryId }).success) problems.push("Sarlavhani kamida 10 ta belgi bilan yozing (1-qadam).");
  if (dirty(p.district, p.equipment)) problems.push("Telefon, karta, Telegram nomi yoki emailni oʻchiring (2-qadam).");
  if (p.languages.length === 0) problems.push("Kamida bitta tilni tanlang (2-qadam).");
  const written = p.services.flatMap((s) => [s.title, s.description, ...s.questions, ...readQa(s.faq).flatMap((f) => [f.question, f.answer])]);
  if (p.services.length === 0) problems.push("Kamida bitta paket qoʻshing (3-qadam).");
  else if (dirty(...written)) problems.push("Telefon, karta, Telegram nomi yoki emailni oʻchiring (3-qadam).");
  else if (!step3.safeParse({ services: p.services.map((s) => ({ ...s, faq: readQa(s.faq) })) }).success) {
    problems.push("Har bir paketda nomi, nimalar kirishi (kamida 10 ta belgi), narxi (kamida 20 000 soʻm) va muddati boʻlsin (3-qadam).");
  }
  if (p.portfolio.length === 0) problems.push("Portfolioga kamida bitta ish qoʻshing (4-qadam).");
  // A link to the creator's Telegram or profile does not stop sending: the admin is warned about it before approving.
  else if (dirty(...p.portfolio.map((i) => i.title))) problems.push("Telefon, karta, Telegram nomi yoki emailni oʻchiring (4-qadam).");
  else if (!step4.safeParse({ items: p.portfolio }).success) problems.push("Portfolioning har bir ishida nomi va video yoki rasm havolasi boʻlsin (4-qadam).");
  return problems;
}

export const PUT = handle(async (req) => {
  const user = await requireRole("PROVIDER");
  const { step, draft, data } = body.parse(await readJson(req));

  const profile = await prisma.providerProfile.findUnique({ where: { userId: user.id } });
  if (profile?.status === "SUSPENDED") throw new HttpError(403, "Profilingiz toʻxtatilgan. Qoʻllab-quvvatlash xizmatiga murojaat qiling.");
  if (draft) {
    if (profile && profile.status !== "DRAFT") throw new HttpError(409, "Bu profil allaqachon yuborilgan.");
    const { serviceIds } = await saveDraft(user, profile, step, draftData.parse(data));
    return ok({ profile: await summary(user.id), serviceIds });
  }
  if (step > 1 && !profile) throw new HttpError(409, "Avval 1-qadamni bajaring.");
  if (profile && step > profile.wizardStep) throw new HttpError(409, "Avval oldingi qadamni bajaring.");
  const advance = (current: number) => Math.min(5, Math.max(current, step + 1));

  if (step === 1) {
    const input = step1.parse(data);
    const category = await prisma.category.findUnique({ where: { id: input.categoryId }, select: { slug: true } });
    if (!category) throw new HttpError(400, "Bunday yoʻnalish mavjud emas.");
    if (!profile) {
      await prisma.providerProfile.create({
        data: {
          userId: user.id, slug: await uniqueSlug(user.name), headline: input.headline, bio: input.bio,
          categoryId: input.categoryId, languages: [], startingPrice: 0, wizardStep: 2,
        },
      });
    } else {
      const kept = findCategory(category.slug)?.subcategories.map((s) => s.slug) ?? [];
      await prisma.$transaction([
        prisma.providerProfile.update({
          where: { id: profile.id },
          data: { headline: input.headline, bio: input.bio, categoryId: input.categoryId, wizardStep: advance(profile.wizardStep) },
        }),
        // A package never keeps a subdirection of another direction.
        prisma.service.updateMany({ where: { profileId: profile.id, subcategory: { notIn: kept } }, data: { subcategory: null } }),
      ]);
    }
  } else if (step === 2) {
    const input = step2.parse(data);
    await prisma.providerProfile.update({
      where: { id: profile!.id },
      data: {
        city: input.city, district: input.district || null, equipment: input.equipment || null,
        languages: input.languages, wizardStep: advance(profile!.wizardStep),
      },
    });
  } else if (step === 3) {
    const input = step3.parse(data);
    const profileId = profile!.id;
    const category = await prisma.category.findUniqueOrThrow({ where: { id: profile!.categoryId }, select: { slug: true } });
    for (const s of input.services) {
      if (s.subcategory && findSubcategory(s.subcategory)?.category.slug !== category.slug) {
        throw new HttpError(400, "Bu ichki yoʻnalish tanlangan yoʻnalishga tegishli emas.");
      }
    }
    await prisma.$transaction(async (tx) => {
      const existing = await tx.service.findMany({
        where: { profileId },
        select: { id: true, _count: { select: { orders: true } } },
      });
      const own = new Set(existing.map((e) => e.id));
      const keep = new Set<string>();
      for (const s of input.services) {
        if (s.id) {
          if (!own.has(s.id)) throw new HttpError(400, "Paketlardan biri sizning profilingizga tegishli emas.");
          keep.add(s.id);
        }
      }
      for (const e of existing) {
        if (keep.has(e.id)) continue;
        // Packages that already have orders are hidden, not deleted, so order history stays intact.
        if (e._count.orders > 0) await tx.service.update({ where: { id: e.id }, data: { isActive: false } });
        else await tx.service.delete({ where: { id: e.id } });
      }
      for (const s of input.services) {
        const fields = {
          title: s.title, description: s.description, price: s.price, deliveryDays: s.deliveryDays, revisions: s.revisions, isActive: true,
          subcategory: s.subcategory, questions: s.questions, faq: s.faq,
        };
        if (s.id) await tx.service.update({ where: { id: s.id }, data: fields });
        else await tx.service.create({ data: { ...fields, profileId } });
      }
      await tx.providerProfile.update({
        where: { id: profileId },
        data: { startingPrice: Math.min(...input.services.map((s) => s.price)), wizardStep: advance(profile!.wizardStep) },
      });
    });
  } else if (step === 4) {
    const input = step4.parse(data);
    const profileId = profile!.id;
    // Before approval any link is taken, because the admin sees it and decides. A public profile is not checked again,
    // so it keeps the links it already holds but takes no new one that leads to the creator.
    if (profile!.status === "APPROVED") {
      const works = await prisma.portfolioItem.findMany({ where: { profileId }, select: { videoUrl: true, imageUrl: true } });
      const held = new Set(personLinks(works));
      const refused = input.items.flatMap((item, i) =>
        (["videoUrl", "imageUrl"] as const)
          .filter((field) => item[field] && hasPersonLink(item[field]!) && !held.has(item[field]!))
          .map((field) => ({ code: "custom" as const, path: ["items", i, field], message: LINK_RULE.message })),
      );
      if (refused.length) throw new ZodError(refused);
    }
    await prisma.$transaction([
      prisma.portfolioItem.deleteMany({ where: { profileId } }),
      prisma.portfolioItem.createMany({
        data: input.items.map((i, idx) => ({
          profileId, title: i.title, videoUrl: i.videoUrl ?? null, imageUrl: i.imageUrl ?? null, sortOrder: idx,
        })),
      }),
      prisma.providerProfile.update({ where: { id: profileId }, data: { wizardStep: advance(profile!.wizardStep) } }),
    ]);
  } else {
    // step 5: submit for admin review
    if (profile!.status !== "DRAFT") throw new HttpError(409, "Bu profil allaqachon yuborilgan.");
    const problems = await incomplete(profile!.id);
    if (problems.length) {
      // The list is built here, so it is put into the request's language here too; the sentence around it is a template
      // that `handle()` recognises (the finished Uzbek sentence is the same as before).
      const say = (text: string) => translateRendered(localeOfRequest(req), text);
      throw new HttpError(422, msg("Profilingiz hali toʻliq emas: {problems}", { problems: problems.map(say).join(" ") }), { problems: problems.map(say) });
    }
    await prisma.providerProfile.update({ where: { id: profile!.id }, data: { status: "PENDING_REVIEW" } });
    await logAudit({ actorId: user.id, action: "PROFILE_SUBMITTED", entity: "ProviderProfile", entityId: profile!.id });
    // Tell the admin on Telegram. Not awaited, so a slow or unreachable Telegram never delays the creator's
    // submit; the helper never throws and is a no-op when Telegram is not configured.
    void notifyProfileSubmitted({ name: user.name, city: profile!.city });
  }

  // What an approved creator wrote (headline, city, prices) is shown on the public lists.
  invalidatePublicListing();
  return ok({ profile: await summary(user.id) });
});
