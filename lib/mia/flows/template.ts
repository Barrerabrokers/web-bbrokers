import { getWhatsAppChannelCredentials } from '../../whatsapp-credentials';
import { assertWhatsAppRegistered, recordWhatsAppRegistrationFailure } from '../../whatsapp-registration';
import { selectWhatsAppSender, checkWhatsAppRegistrationError } from '../../whatsapp-send';

// Only approved, numbered templates whose rendered body equals the complete node.
export function templateParams(body: string, text: string) {
  const literal = body.split(/\{\{\d+\}\}/);
  const vars = [...body.matchAll(/\{\{(\d+)\}\}/g)];
  if (vars.some((v, i) => Number(v[1]) !== i + 1) || literal.slice(1, -1).some((x) => !x)) return;
  const values: string[] = [];
  if (!text.startsWith(literal[0])) return;
  let offset = literal[0].length;
  for (const [i, part] of literal.slice(1).entries()) {
    const end = i === vars.length - 1 ? text.length - part.length : text.indexOf(part, offset);
    if (end <= offset || !text.startsWith(part, end)) return;
    const value = text.slice(offset, end);
    if (/[\r\n\t]/.test(value)) return;
    values.push(value);
    offset = end + part.length;
  }
  if (offset === text.length) return values;
}
export function matchesReplies(components: any[], buttons: { id: string; title: string }[]) {
  const quick = components.filter((x) => x.type === 'BUTTONS').flatMap((x) => x.buttons || []);
  return (
    quick.length === buttons.length &&
    buttons.every((b, i) => quick[i]?.type === 'QUICK_REPLY' && quick[i]?.text === b.title)
  );
}
export async function guidedTemplate(
  phone: string,
  phoneId: string | undefined,
  text: string,
  image: string | undefined,
  buttons: { id: string; title: string }[],
) {
  const stored = await getWhatsAppChannelCredentials();
  const sender = selectWhatsAppSender(
    phoneId,
    {
      token: process.env.WHATSAPP_ACCESS_TOKEN || stored?.accessToken || process.env.META_ACCESS_TOKEN,
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || stored?.phoneNumberId,
    },
    process.env.WHATSAPP_TEST_ACCESS_TOKEN,
  );
  const { channelCredentials } = await import('../../mia-sales-worker');
  const { waba, managementToken } = await channelCredentials();
  if (!waba) return;
  const version = process.env.WHATSAPP_GRAPH_VERSION || 'v23.0',
    base = 'https://graph.facebook.com/' + version + '/';
  let res: Response | undefined;
  for (const token of new Set([managementToken, sender.token].filter(Boolean))) {
    res = await fetch(base + waba + '/message_templates?fields=name,language,status,components&limit=250', {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) break;
  }
  if (!res?.ok) return;
  for (const t of (await res.json()).data || []) {
    if (
      t.status !== 'APPROVED' ||
      !/^es(_AR)?$/.test(t.language) ||
      t.components.some((x: any) => !['BODY', 'HEADER', 'BUTTONS'].includes(x.type))
    )
      continue;
    if (!matchesReplies(t.components, buttons)) continue;
    const header = t.components.find((x: any) => x.type === 'HEADER');
    if (image ? header?.format !== 'IMAGE' : !!header) continue;
    const params = templateParams(t.components.find((x: any) => x.type === 'BODY')?.text || '', text);
    if (!params) continue;
    const components = [];
    if (image) components.push({ type: 'header', parameters: [{ type: 'image', image: { link: image } }] });
    if (params.length)
      components.push({ type: 'body', parameters: params.map((value) => ({ type: 'text', text: value })) });
    buttons.forEach((b, i) =>
      components.push({
        type: 'button',
        sub_type: 'quick_reply',
        index: String(i),
        parameters: [{ type: 'payload', payload: b.id }],
      }),
    );
    await assertWhatsAppRegistered(sender, version);
    const sent = await fetch(base + sender.phoneNumberId + '/messages', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + sender.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone,
        type: 'template',
        template: { name: t.name, language: { code: t.language }, components },
      }),
      signal: AbortSignal.timeout(15000),
    });
    const body = await sent.json();
    if (!sent.ok) {
      try {
        checkWhatsAppRegistrationError(sender.phoneNumberId, body);
      } catch (error) {
        await recordWhatsAppRegistrationFailure(error, phone, text);
        throw error;
      }
    }
    if (!sent.ok || !body.messages?.[0]?.id) throw Error('guided-template-review');
    return String(body.messages[0].id);
  }
}
