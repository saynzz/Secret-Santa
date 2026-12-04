const BASE = process.env.API_URL ?? 'http://localhost:3000';
const PASSWORD = '123456';
const PEOPLE = [
  { name: 'Айгерим', email: 'aigerim@test.kz' },
  { name: 'Болат', email: 'bolat@test.kz' },
  { name: 'Дана', email: 'dana@test.kz' },
];

async function call(method, path, token, body) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = new Error(`${method} ${path} → ${res.status} ${data?.error?.code ?? ''} ${data?.error?.message ?? ''}`);
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

async function account(p) {
  try {
    return (await call('POST', '/auth/register', null, { ...p, password: PASSWORD })).token;
  } catch (e) {
    if (e.code !== 'EMAIL_TAKEN') throw e;
    return (await call('POST', '/auth/login', null, { email: p.email, password: PASSWORD })).token;
  }
}

try {
  const tokens = [];
  for (const p of PEOPLE) tokens.push(await account(p));

  const day = 24 * 60 * 60 * 1000;
  const group = await call('POST', '/groups', tokens[0], {
    name: 'Демо: Офис 2026',
    budget: 10000,
    currency: 'KZT',
    drawAt: new Date(Date.now() + 3 * day).toISOString(),
    exchangeAt: new Date(Date.now() + 14 * day).toISOString(),
  });
  for (const t of tokens.slice(1)) await call('POST', `/invites/${group.inviteCode}/join`, t);

  console.log('\n✅ Готово\n');
  for (const p of PEOPLE) console.log(`  ${p.name.padEnd(8)} ${p.email.padEnd(18)} пароль: ${PASSWORD}`);
  console.log(`\n  Группа «${group.name}», код ${group.inviteCode}`);
  console.log(`  Войти: ${BASE}/login`);
  console.log('  Айгерим — организатор: она может провести жеребьёвку.\n');
} catch (e) {
  console.error(`\n❌ ${e.message}`);
  console.error(`Проверьте, что приложение запущено и открывается ${BASE}\n`);
  process.exit(1);
}
