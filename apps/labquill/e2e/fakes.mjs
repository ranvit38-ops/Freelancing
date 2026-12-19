/**
 * Stand-ins for the services Labquill talks to, so the end-to-end test drives
 * the real code paths without real keys, real money or real inboxes.
 *
 *   node e2e/fakes.mjs            # model :4555, email :4556, Google :4557, Stripe :4558
 *
 * Start the app pointed at them:
 *   ANTHROPIC_API_KEY=sk-ant-fake ANTHROPIC_BASE_URL=http://127.0.0.1:4555
 *   RESEND_API_KEY=re_fake EMAIL_FROM="Labquill <hello@labquill.test>" RESEND_BASE_URL=http://127.0.0.1:4556
 *   GOOGLE_CLIENT_ID=fake GOOGLE_CLIENT_SECRET=fake GOOGLE_OAUTH_TOKEN_URL=http://127.0.0.1:4557/token
 *
 * Google's token endpoint answers any code with a verified identity token
 * for the address in the code itself: code=someone@example.com signs in as
 * them. Only a stand-in could do that, which is the point of one.
 *
 * Every request is kept in memory; GET /__log on either port returns them, and
 * DELETE /__log clears them, so the test can assert on what was sent.
 *
 * A key starting sk-ant-bad gets a 401, as a revoked key would, and
 * GET /v1/models answers, for checking a lab's own key.
 *
 * POST /__fail-next on the model port makes its next answer a 500, and
 * POST /__refuse-next makes it a refusal. An email to fail@labquill.test gets
 * a 422. Switches rather than magic words in a prompt, because a lab's
 * records are fed back into later prompts and a magic word would follow.
 */
import http from 'node:http';
import JSZip from 'jszip';

let next = null;

function serve(port, handle) {
  const log = [];
  http
    .createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        if (req.url === '/__fail-next' || req.url === '/__refuse-next') {
          next = req.url === '/__fail-next' ? 'fail' : 'refuse';
          res.writeHead(204);
          return res.end();
        }
        if (req.url === '/__log') {
          if (req.method === 'DELETE') log.length = 0;
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(JSON.stringify(log));
        }
        let json = {};
        try {
          json = JSON.parse(body || '{}');
        } catch {}
        log.push({ url: req.url, headers: req.headers, body: json, raw: body });
        handle(req, res, json, body);
      });
    })
    .listen(port, '127.0.0.1');
}

/** The smallest value that satisfies a JSON Schema, with recognisable text. */
function fromSchema(schema, key = 'value') {
  if (schema.enum) return schema.enum[0];
  if (schema.const !== undefined) return schema.const;
  if (schema.anyOf) return fromSchema(schema.anyOf[0], key);
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== 'null') : schema.type;
  if (type === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(schema.properties ?? {})) out[k] = fromSchema(v, k);
    return out;
  }
  if (type === 'array') return [fromSchema(schema.items ?? { type: 'string' }, key)];
  if (type === 'integer' || type === 'number') return 1;
  if (type === 'boolean') return false;
  if (schema.format === 'date' || /On$|date/i.test(key)) return '2026-10-16';
  return `Fake ${key}`;
}

/** A materials list: two items, one with a lot; says whether a PDF reached the model. */
function fakeMaterials(sent) {
  const content = sent.messages?.[0]?.content;
  const gotPdf = Array.isArray(content) && content.some((c) => c.type === 'document' && c.source?.media_type === 'application/pdf');
  const blank = { category: '', supplier: '', catalogNumber: '', unit: '', storage: '', lotCode: '', quantity: '', expiresOn: '', notes: '' };
  return {
    items: [
      { ...blank, name: 'Fake Tris base', supplier: 'Sigma', catalogNumber: 'T1503', unit: 'g', storage: 'Shelf 3', lotCode: 'SLCD1234', quantity: '500', expiresOn: '2027-06-30', notes: gotPdf ? 'read from a PDF' : 'read from text' },
      { ...blank, name: 'Fake anti-GFP antibody', category: 'antibody', storage: '-20 freezer B, box 4' },
    ],
    unreadable: '',
  };
}

/** Answers every JSON shape the app parses without a schema. */
const LOOSE_JSON = {
  summary: 'Fake summary of the run.',
  answer: 'Fake answer drawn from the lab records.',
  observations: ['Fake observation'],
  possibleIssues: ['Fake issue'],
  missingInformation: ['Fake missing detail'],
  comparison: 'Fake comparison',
  suggestedQuestions: ['Fake question?'],
  uncertainties: ['Fake uncertainty'],
  usedExperiments: [],
  literature: [],
  usedPmids: [],
  suggestions: ['Fake suggestion'],
  whoToAsk: [],
  whereToLook: [],
};

/**
 * LabBot's "fill in for me", answered the way the model would: from the real
 * ids in the lists it was sent, so every card can be saved for real.
 */
function labbotPlan(prompt) {
  const blocks = JSON.parse(prompt).flatMap((m) => (typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content));
  const text = blocks.map((b) => (b.type === 'text' ? b.text : '')).join('\n');
  // A photo of notes: what a model would read off the page, one line of it.
  if (blocks.some((b) => b.type === 'image')) {
    return {
      reply: 'Read your photo. One word on the second line was too faint to read, so it is left out.',
      experiments: [],
      notes: [],
      tasks: [{ title: 'LabBot photo task: relabel freezer box 4', dueOn: '' }],
      samples: [],
    };
  }
  const id = (section) => text.split(`${section}:\n`)[1]?.match(/- ([0-9a-f-]{36}): /)?.[1] ?? '';
  const firstRun = text.match(/- ([0-9a-f-]{36}): EXP-001 /)?.[1] ?? id('Experiments (newest first)');
  return {
    reply: 'Prepared a run, a note, two tasks and three samples.',
    experiments: [
      {
        projectId: id('Projects'),
        title: 'Batch 3 at 30 C',
        performedOn: '',
        objective: 'Surface tension of batch 3.',
        protocolVersionId: '',
        protocolNotes: '',
        conditions: [{ name: 'Temperature', value: '30', unit: '°C' }],
        dataLocation: 'Lab PC',
        notes: 'Noisy after sample 6.',
        nextSteps: '',
      },
    ],
    notes: firstRun ? [{ experimentId: firstRun, body: 'LabBot note: the ring was dirty, redo samples 6 to 9.' }] : [],
    tasks: [
      { title: 'LabBot task: order pipette tips', dueOn: '' },
      { title: 'LabBot task: book the TEM', dueOn: '2026-12-04' },
    ],
    samples: [{ codes: ['LB-1', 'LB-2', 'LB-3'], description: 'Soil from site B', projectId: '' }],
    events: [
      { title: 'LabBot event: group meeting', onDate: '2026-12-03', atTime: '14:00', notes: 'Room 204' },
      { title: 'LabBot event: seminar', onDate: '', atTime: '', notes: '' },
    ],
  };
}

serve(4555, (req, res, sent) => {
  // A lab's own key: anything starting sk-ant-bad is refused, as Anthropic
  // refuses a revoked key; any other key works.
  if (String(req.headers['x-api-key'] ?? '').startsWith('sk-ant-bad')) {
    res.writeHead(401, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }));
  }
  if (req.method === 'GET' && req.url.startsWith('/v1/models')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ data: [{ id: 'claude-fake', type: 'model' }], has_more: false }));
  }
  const prompt = JSON.stringify(sent.messages ?? []);
  const mode = next;
  next = null;
  if (mode === 'fail') {
    res.writeHead(500, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'fake outage' } }));
  }
  const refuse = mode === 'refuse';
  const schema = sent.output_config?.format?.schema;
  const text = refuse
    ? ''
    : /You help a researcher record their lab work/.test(String(sent.system ?? ''))
      ? JSON.stringify(labbotPlan(prompt))
      : /materials document into inventory records/.test(String(sent.system ?? ''))
        ? JSON.stringify(fakeMaterials(sent))
      : schema
        ? JSON.stringify(fromSchema(schema))
      : /briefing/i.test(prompt)
        ? 'Fake briefing: the lab is studying things.'
        : sent.stream
          ? 'Fake LabBot answer about the lab.'
          : JSON.stringify(LOOSE_JSON);
  const stop = refuse ? 'refusal' : 'end_turn';
  const model = sent.model;
  if (!sent.stream) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(
      JSON.stringify({
        id: 'msg_fake',
        type: 'message',
        role: 'assistant',
        model,
        stop_reason: stop,
        content: text ? [{ type: 'text', text }] : [],
        usage: { input_tokens: 10, output_tokens: 10 },
      }),
    );
  }
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  send('message_start', {
    message: { id: 'msg_fake', type: 'message', role: 'assistant', model, content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 0 } },
  });
  send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  for (const word of (text || ' ').split(/(?<= )/)) send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: word } });
  send('content_block_stop', { index: 0 });
  send('message_delta', { delta: { stop_reason: stop }, usage: { output_tokens: 10 } });
  send('message_stop', {});
  res.end();
});

serve(4556, (req, res, sent) => {
  const to = (sent.to ?? [])[0] ?? '';
  if (to === 'fail@labquill.test') {
    res.writeHead(422, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ name: 'validation_error', message: 'fake rejection' }));
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ id: `fake-email-${Date.now()}` }));
});

/**
 * A Google Sheet exported as .xlsx, whose numbers change on every export, so
 * a refresh can be told apart from a stale copy. Export number n has
 * concentration values n, 2n, 3n.
 */
let exports = 0;
async function sheetXlsx() {
  exports += 1;
  const n = exports;
  const cell = (ref, v) => (typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${v}</t></is></c>`);
  const rows = [
    ['sample', 'concentration'],
    ['A', n],
    ['B', 2 * n],
    ['C', 3 * n],
  ]
    .map((r, i) => `<row r="${i + 1}">${cell(`A${i + 1}`, r[0])}${cell(`B${i + 1}`, r[1])}</row>`)
    .join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  zip.file('xl/workbook.xml', '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="Sheet1" sheetId="1"/></sheets></workbook>');
  zip.file('xl/worksheets/sheet1.xml', `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

serve(4557, async (req, res, _json, raw) => {
  // Google Drive: an access token of "denied" is refused, as Drive refuses a
  // Sheet that was never picked through Labquill; any other token works.
  if (req.url.startsWith('/drive/v3/files/')) {
    if (req.headers.authorization === 'Bearer denied') {
      res.writeHead(404, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: { code: 404, message: 'File not found' } }));
    }
    const body = await sheetXlsx();
    res.writeHead(200, { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-length': body.length });
    return res.end(body);
  }
  const code = new URLSearchParams(raw).get('code') ?? '';
  if (!code.includes('@')) {
    res.writeHead(400, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ error: 'invalid_grant' }));
  }
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const idToken = `${part({ alg: 'none' })}.${part({ email: code, name: code.split('@')[0], email_verified: true })}.`;
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ id_token: idToken }));
});

/**
 * Stripe on :4558: Checkout, subscriptions, cancelling, the Customer Portal.
 * The app's Stripe client points here with STRIPE_API_BASE. Checkout and the
 * portal are pages the browser visits, as on stripe.com: visiting the
 * checkout page "pays" and sends the browser to the app's success URL.
 * Webhooks are signed by the test itself with the shared STRIPE_WEBHOOK_SECRET.
 * POST /__set/<sub> {status, periodEndInDays} plays out a renewal that failed
 * or went through. Price ids ending in Y are yearly.
 */
const sessions = new Map();
const stripeSubs = new Map();
const portals = new Map();
let stripeSeq = 0;
// The run stamp keeps ids unique across restarts, as real Stripe ids are.
const stripeRun = Date.now().toString(36);
const stripeId = (prefix) => `${prefix}_FAKE${stripeRun}${String(++stripeSeq).padStart(8, "0")}`;
const stripeDays = (n) => Math.floor(Date.now() / 1000) + Math.round(n * 86_400);
const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(body === undefined ? '' : JSON.stringify(body));
};
/** Stripe's form encoding, a[b][0][c]=v, back into objects. */
function stripeForm(raw) {
  const out = {};
  for (const [key, value] of new URLSearchParams(raw)) {
    const path = key.replace(/\]/g, '').split('[');
    let node = out;
    path.forEach((part, i) => {
      if (i === path.length - 1) node[part] = value;
      else node = node[part] ??= {};
    });
  }
  return out;
}
const subObject = (s) => ({
  id: s.id,
  object: 'subscription',
  status: s.status,
  cancel_at_period_end: s.cancelAtPeriodEnd,
  customer: s.customer,
  metadata: s.metadata,
  items: { object: 'list', data: [{ id: s.itemId, object: 'subscription_item', price: { id: s.price, object: 'price' }, current_period_end: s.periodEnd }] },
});
serve(4558, (req, res, parsed, raw) => {
  const url = new URL(req.url, 'http://127.0.0.1:4558');
  const path = url.pathname;
  const body = req.headers['content-type']?.includes('json') ? parsed : stripeForm(raw);
  const notFound = () => json(res, 404, { error: { type: 'invalid_request_error', message: `No such object: ${path}` } });

  if (path === '/v1/checkout/sessions' && req.method === 'POST') {
    const id = stripeId('cs_test');
    sessions.set(id, {
      id,
      price: body.line_items?.['0']?.price,
      workspaceId: body.client_reference_id,
      metadata: body.subscription_data?.metadata ?? {},
      customer: body.customer ?? null,
      success: body.success_url,
      subscription: null,
    });
    return json(res, 200, { id, object: 'checkout.session', url: `http://127.0.0.1:4558/checkout/${id}`, client_reference_id: body.client_reference_id });
  }
  let m = /^\/v1\/checkout\/sessions\/([\w]+)$/.exec(path);
  if (m) {
    const s = sessions.get(m[1]);
    if (!s) return notFound();
    return json(res, 200, { id: s.id, object: 'checkout.session', client_reference_id: s.workspaceId, subscription: s.subscription, customer: s.customer });
  }
  // The customer pays on "Stripe", and is sent back to the app.
  m = /^\/checkout\/([\w]+)$/.exec(path);
  if (m && sessions.has(m[1])) {
    const s = sessions.get(m[1]);
    const sub = {
      id: stripeId('sub'),
      itemId: stripeId('si'),
      customer: s.customer ?? stripeId('cus'),
      price: s.price,
      status: 'active',
      cancelAtPeriodEnd: false,
      metadata: s.metadata,
      periodEnd: stripeDays(String(s.price).endsWith('Y') ? 365 : 30),
    };
    stripeSubs.set(sub.id, sub);
    s.subscription = sub.id;
    s.customer = sub.customer;
    res.writeHead(302, { location: s.success.replace('{CHECKOUT_SESSION_ID}', s.id) });
    return res.end();
  }
  m = /^\/v1\/subscriptions\/([\w]+)$/.exec(path);
  if (m) {
    const sub = stripeSubs.get(m[1]);
    if (!sub) return notFound();
    if (req.method === 'POST') {
      if (body.cancel_at_period_end !== undefined) sub.cancelAtPeriodEnd = body.cancel_at_period_end === 'true';
      if (body.items?.['0']?.price) sub.price = body.items['0'].price;
    }
    return json(res, 200, subObject(sub));
  }
  if (path === '/v1/billing_portal/sessions' && req.method === 'POST') {
    const id = stripeId('bps');
    portals.set(id, { customer: body.customer, returnUrl: body.return_url, flow: body.flow_data ?? null });
    return json(res, 200, { id, object: 'billing_portal.session', url: `http://127.0.0.1:4558/portal/${id}` });
  }
  // The portal: a plan change confirmed here is applied, then back to the app.
  m = /^\/portal\/([\w]+)$/.exec(path);
  if (m && portals.has(m[1])) {
    const p = portals.get(m[1]);
    const change = p.flow?.subscription_update_confirm;
    if (change) {
      const sub = stripeSubs.get(change.subscription);
      if (sub) {
        sub.price = change.items['0'].price;
        sub.periodEnd = stripeDays(String(sub.price).endsWith('Y') ? 365 : 30);
      }
      res.writeHead(302, { location: p.flow.after_completion?.redirect?.return_url ?? p.returnUrl });
      return res.end();
    }
    res.writeHead(200, { 'content-type': 'text/html' });
    return res.end(`<!doctype html><title>Stripe portal</title><h1>Fake Stripe customer portal</h1><a href="${p.returnUrl}">Return</a>`);
  }
  m = /^\/__set\/([\w]+)$/.exec(path);
  if (m && stripeSubs.has(m[1])) {
    const sub = stripeSubs.get(m[1]);
    if (body.status) sub.status = body.status;
    if (body.periodEndInDays !== undefined) sub.periodEnd = stripeDays(Number(body.periodEndInDays));
    return json(res, 200, { ok: true });
  }
  notFound();
});

console.log('fakes: model :4555, email :4556, Google token and Drive :4557, Stripe :4558');
