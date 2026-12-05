import { randomInt } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { assignments, db, exclusions, groups, memberships, users } from '../../db/index.js';
import { ApiError, badRequest, conflict, notFound } from '../../lib/errors.js';
import { publicUser } from '../../lib/serializers.js';
import { notifyMany } from '../notify.js';
import { emitToUsers } from '../realtime.js';
import { draw, MIN_PARTICIPANTS, validatePairs } from './algorithm.js';

type Locale = 'ru' | 'kk' | 'en';

export function explain(code: string, blocked: { name: string }[], available: { name: string }[], locale: string = 'ru'): string {
  const l: Locale = locale === 'kk' || locale === 'en' ? locale : 'ru';
  const names = (xs: { name: string }[]) => xs.map((x) => x.name).join(', ');
  if (code === 'TOO_FEW_PARTICIPANTS') {
    return {
      ru: `Для жеребьёвки нужно минимум ${MIN_PARTICIPANTS} участника`,
      kk: `Жеребе үшін кемінде ${MIN_PARTICIPANTS} қатысушы керек`,
      en: `The draw needs at least ${MIN_PARTICIPANTS} participants`,
    }[l];
  }
  if (blocked.length === 1 && available.length === 0) {
    const n = blocked[0].name;
    return {
      ru: `${n} не может никому дарить: исключён(а) со всеми участниками. Уберите часть исключений.`,
      kk: `${n} ешкімге сыйлық бере алмайды: барлық қатысушымен шектеу қойылған. Шектеулердің бір бөлігін алып тастаңыз.`,
      en: `${n} can't give to anyone: excluded with every participant. Remove some exclusions.`,
    }[l];
  }
  const b = names(blocked);
  const a = names(available);
  return {
    ru: `Жеребьёвка невозможна: ${b} могут дарить только ${a} — получателей меньше, чем дарителей. Уберите часть исключений или пригласите ещё участников.`,
    kk: `Жеребе мүмкін емес: ${b} тек мына адамдарға сыйлық бере алады: ${a}. Алушылар берушілерден аз. Шектеулердің бір бөлігін алып тастаңыз немесе тағы қатысушы шақырыңыз.`,
    en: `The draw is impossible: ${b} can only give to ${a}, so there are fewer recipients than givers. Remove some exclusions or invite more people.`,
  }[l];
}

const CODE_LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const CODE_DIGITS = '23456789';

export function pickupCodes(n: number): string[] {
  const out = new Set<string>();
  while (out.size < n) {
    const l = () => CODE_LETTERS[randomInt(CODE_LETTERS.length)];
    const d = () => CODE_DIGITS[randomInt(CODE_DIGITS.length)];
    out.add(`${l()}${l()}-${d()}${d()}`);
  }
  return [...out];
}

export async function runDraw(groupId: string, opts: { dryRun?: boolean } = {}) {
  const [group] = await db.select().from(groups).where(eq(groups.id, groupId));
  if (!group) throw notFound('Группа не найдена');
  if (group.status !== 'OPEN') throw conflict('ALREADY_DRAWN', 'Жеребьёвка уже проведена');

  const members = await db
    .select({ user: users })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.groupId, groupId));
  const byId = new Map(members.map((m) => [m.user.id, m.user]));
  const ids = [...byId.keys()];
  const ex = (await db.select().from(exclusions).where(eq(exclusions.groupId, groupId))).map(
    (e) => [e.userAId, e.userBId] as [string, string],
  );

  const result = draw(ids, ex);
  if (!result.ok) {
    const blocked = result.blockedGivers.map((id) => publicUser(byId.get(id)!));
    const available = result.availableReceivers.map((id) => publicUser(byId.get(id)!));
    throw badRequest(
      result.code === 'TOO_FEW_PARTICIPANTS' ? 'DRAW_TOO_FEW' : 'DRAW_IMPOSSIBLE',
      explain(result.code, blocked, available),
      { blockedGivers: blocked, availableReceivers: available },
    );
  }

  if (validatePairs(ids, ex, result.pairs).length) {
    throw new ApiError(500, 'DRAW_INVALID', 'Внутренняя ошибка жеребьёвки');
  }

  if (opts.dryRun) return { ok: true as const, participants: ids.length };

  await db.transaction(async (tx) => {
    const upd = await tx
      .update(groups)
      .set({ status: 'DRAWN', lastDrawError: null })
      .where(and(eq(groups.id, groupId), eq(groups.status, 'OPEN')))
      .returning({ id: groups.id });
    if (upd.length !== 1) throw conflict('ALREADY_DRAWN', 'Жеребьёвка уже проведена');
    const pairs = [...result.pairs];
    const codes = group.mode === 'OFFICE' ? pickupCodes(pairs.length) : [];
    await tx
      .insert(assignments)
      .values(pairs.map(([giverId, receiverId], i) => ({ groupId, giverId, receiverId, pickupCode: codes[i] ?? null })));
  });

  emitToUsers(ids, 'group:updated', { groupId });
  await notifyMany(ids, 'draw_done', groupId, { group: group.name });
  return { ok: true as const, participants: ids.length };
}
