import { beforeEach, describe, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({
  query:vi.fn(),send:vi.fn(),ack:vi.fn(),customer:vi.fn(),admin:vi.fn(),menu:vi.fn(),
  link:vi.fn(),lead:vi.fn(),photo:vi.fn(),retryPhoto:vi.fn(),transaction:vi.fn(),
  commands:vi.fn(),rich:vi.fn(),arrivals:vi.fn(),convert:vi.fn(),notify:vi.fn(),
}));
vi.mock('@/lib/telegram/produkt-erstellung',()=>({handleAdminFoto:m.photo,retryAdminFoto:m.retryPhoto}));
vi.mock('@/lib/db',()=>({query:m.query,withTransaction:m.transaction}));
vi.mock('@/lib/db/leads',()=>({leadAusKanalErstellen:m.lead,leadKonvertierenZuCustomer:m.convert}));
vi.mock('@/lib/notifications/lead-notify',()=>({notifyNewLead:m.notify}));
vi.mock('@/lib/db/customer-telegram',()=>({customerByTelegramChatId:m.customer,customerTelegramVerknuepfen:m.link}));
vi.mock('@/lib/db/admin-telegram',()=>({adminTelegramVerknuepfen:m.link}));
vi.mock('@/lib/telegram/role-resolver',()=>({benutzerByTelegramChatId:m.admin}));
vi.mock('@/lib/telegram/client',()=>({sendMessage:m.send,sendPhoto:m.send,sendRichMessage:m.rich,answerPreCheckoutQuery:vi.fn(),answerCallbackQuery:m.ack,setChatMenuButton:m.menu,setMyCommands:m.commands}));
vi.mock('@/lib/telegram/neuheiten',async()=>({
  neuheitenLaden:m.arrivals,
  neuheitenRichMessage:(await import('@/lib/telegram/rich-messages')).neuheitenRichMessage,
}));
vi.mock('@/lib/db/feature-flags',()=>({isFeatureEnabled:vi.fn().mockResolvedValue(true)}));
vi.mock('@/lib/db/marketing-strings',()=>({getMarketingString:vi.fn().mockResolvedValue('')}));
vi.mock('@/lib/db/system-einstellungen',()=>({systemEinstellungenLaden:vi.fn().mockResolvedValue({firma_email:'curator@example.test'})}));
vi.mock('@/lib/telegram/payment-handler',()=>({handleSuccessfulPayment:vi.fn()}));
vi.mock('@/lib/telegram/customer-commands',()=>({handleCustomerCommand:vi.fn()}));
vi.mock('@/lib/site-url',()=>({getSiteUrl:()=> 'https://example.test'}));
import { POST } from '@/app/api/telegram/webhook/[secret]/route';
import { NextRequest } from 'next/server';
async function post(update:object) {
 return POST(new NextRequest('https://example.test/api/telegram/webhook/secret',{method:'POST',headers:{'x-telegram-bot-api-secret-token':'secret'},body:JSON.stringify({update_id:1,...update})}),{params:Promise.resolve({secret:'secret'})});
}
const message=(type='group',text='hello')=>({message_id:1,date:0,from:{id:42,first_name:'A',is_bot:false},chat:{id:type==='private'?42:-42,type},text});
const transactionClient = { query: vi.fn() };
beforeEach(()=>{
  vi.clearAllMocks();
  m.query.mockResolvedValue({rows:[{id:1,username:'GalleryBot',access_token:'test',webhook_verify_token:'secret'}]});
  m.send.mockResolvedValue({});m.ack.mockResolvedValue(true);m.menu.mockResolvedValue(true);
  m.customer.mockResolvedValue(null);m.admin.mockResolvedValue(null);
  m.commands.mockResolvedValue(true);m.rich.mockResolvedValue({});m.arrivals.mockResolvedValue([]);
  m.convert.mockResolvedValue(undefined);m.notify.mockResolvedValue(undefined);
  m.lead.mockResolvedValue({ id: 'lead', created: true });
  m.transaction.mockImplementation(work => work(transactionClient));
});
describe('webhook private boundary',()=>{
 it('passes a stable message identity into durable photo intake',async()=>{
  m.admin.mockResolvedValue({id:'admin'});
  await post({message:{...message('private'),message_id:123,photo:[{file_id:'p',width:10,height:10}]}});
  expect(m.photo).toHaveBeenCalledWith(expect.objectContaining({messageId:123,chatId:42,benutzerId:'admin'}));
 });
 it('allows only a current private admin to retry their receipt',async()=>{
  const receiptId='11111111-1111-4111-8111-111111111111';
  m.admin.mockResolvedValue({id:'admin'});
  await post({callback_query:{id:'cq',from:{id:42},message:message('private'),data:`tgphoto:${receiptId}`}});
  expect(m.retryPhoto).toHaveBeenCalledWith(expect.objectContaining({receiptId,chatId:42,benutzerId:'admin'}));
 });
 it('does not retry a receipt for a guest',async()=>{
  await post({callback_query:{id:'cq',from:{id:42},message:message('private'),data:'tgphoto:11111111-1111-4111-8111-111111111111'}});
  expect(m.retryPhoto).not.toHaveBeenCalled();
 });
 it('resets the native admin menu entry when the current identity is a guest',async()=>{
  await post({message:message('private','/menu')});
  expect(m.menu).toHaveBeenCalledWith('test','Каталог','https://example.test/tg',42);
 });
 it.each([{channel_post:message('channel')},{message:message()},{message:{...message(),photo:[{file_id:'x'}]}}])('ignores passive non-private updates before lead and role lookups',async update=>{
  expect((await post(update)).status).toBe(200);expect(m.send).not.toHaveBeenCalled();expect(m.customer).not.toHaveBeenCalled();expect(m.admin).not.toHaveBeenCalled();expect(m.lead).not.toHaveBeenCalled();
 });
 it('redirects group commands without exposing token or personal content',async()=>{
  await post({message:message('group','/start@GalleryBot sensitive-token-123')});
  expect(m.send).toHaveBeenCalledOnce();expect(JSON.stringify(m.send.mock.calls)).toContain('https://t.me/GalleryBot?start=menu');expect(JSON.stringify(m.send.mock.calls)).not.toContain('sensitive-token');expect(m.link).not.toHaveBeenCalled();
 });
 it.each([message('group'),{...message('private'),chat:{id:99,type:'private'}}])('acknowledges unsafe callbacks without role lookups',async msg=>{
  await post({callback_query:{id:'cq',from:{id:42},message:msg,data:'orders'}});
  expect(m.ack).toHaveBeenCalledOnce();expect(m.customer).not.toHaveBeenCalled();expect(m.send).not.toHaveBeenCalled();
 });
 it('resolves public item starts before account linking',async()=>{
  m.query.mockResolvedValueOnce({rows:[{id:1,username:'GalleryBot',access_token:'test',webhook_verify_token:'secret'}]}).mockResolvedValueOnce({rows:[{name:'Vase',slug:'vase'}]});
  await post({message:message('private','/start item_12345678-1234-1234-1234-123456789abc')});
  expect(m.link).not.toHaveBeenCalled();expect(JSON.stringify(m.send.mock.calls)).toContain('/tg/produkt/vase');
 });
 it('preserves exact product context on inquiry starts',async()=>{
  m.query.mockResolvedValueOnce({rows:[{id:1,username:'GalleryBot',access_token:'test',webhook_verify_token:'secret'}]}).mockResolvedValueOnce({rows:[{name:'Vase & cup',slug:'vase-cup'}]});
  await post({message:message('private','/start ask_12345678-1234-1234-1234-123456789abc')});
  const url=new URL(m.send.mock.calls[0][3].reply_markup.inline_keyboard[0][0].web_app.url);
  expect(url.pathname).toBe('/tg/kontakt');expect(url.searchParams.get('name')).toBe('Vase & cup');expect(url.searchParams.get('produkt')).toBe('12345678-1234-1234-1234-123456789abc');expect(m.link).not.toHaveBeenCalled();
  expect(m.send.mock.calls[0][2]).toBe('Vase & cup');
 });
 it.each(['help','rules'])('offers group orientation only when %s is explicitly requested',async command=>{
  await post({message:message('group',`/${command}@GalleryBot`)});
  expect(m.send.mock.calls[0]?.[2]).toContain('Правила');
  expect(m.send.mock.calls[0]?.[2]).toContain('личные данные');
  expect(m.lead).not.toHaveBeenCalled();
 });
 it('unavailable products cannot leak product details or trigger linking',async()=>{
  m.query.mockResolvedValueOnce({rows:[{id:1,username:'GalleryBot',access_token:'test',webhook_verify_token:'secret'}]}).mockResolvedValueOnce({rows:[]});
  await post({message:message('private','/start item_12345678-1234-1234-1234-123456789abc')});
  expect(m.send.mock.calls[0][2]).toContain('недоступен');expect(m.link).not.toHaveBeenCalled();
  expect(m.query.mock.calls[1][0]).toContain("b2c_mode != 'hidden'");
 });

});

describe('customer chat and inbox', () => {
  const customer = { id: 'customer', vorname: 'Анна', email: 'anna@example.test' };

  it('sends a first-start welcome with working labels and the public command menu', async () => {
    await post({ message: message('private', '/start') });
    const welcome = m.send.mock.calls[0][3];
    expect(welcome.caption).toContain('Спросить куратора');
    expect(welcome.caption).not.toMatch(/сертификат|подписаться/i);
    expect(welcome.reply_markup.inline_keyboard.flat()).toHaveLength(5);
    expect(welcome.reply_markup.inline_keyboard.flat()).toContainEqual(
      expect.objectContaining({ text: '🎬 Лента', web_app: { url: 'https://example.test/tg/instagram' } }),
    );
    expect(m.commands.mock.calls[0][1].map((command: { command: string }) => command.command)).not.toContain('orders');
  });

  it.each([null, customer])('confirms one committed inbox entry across Telegram retries (%j)', async linked => {
    m.customer.mockResolvedValue(linked);
    m.lead.mockResolvedValueOnce({ id: 'lead', created: true }).mockResolvedValueOnce({ id: 'lead', created: false });
    const update = { message: message('private', 'Есть ли доставка в Астану?') };
    expect((await post(update)).status).toBe(200);
    expect((await post(update)).status).toBe(200);
    expect(m.lead).toHaveBeenNthCalledWith(1, expect.objectContaining({
      externe_id: 'tg:42:1',
      text: update.message.text,
      kontakt_email: linked?.email,
    }), transactionClient);
    expect(m.lead.mock.calls[1][0].externe_id).toBe('tg:42:1');
    expect(m.notify).toHaveBeenCalledOnce();
    expect(m.convert).toHaveBeenCalledTimes(linked ? 1 : 0);
    expect(m.send).toHaveBeenCalledOnce();
    expect(m.send.mock.calls[0][2]).toContain('Сообщение получено');
  });

  it.each([null, customer])('asks for a resend when the inbox transaction fails (%j)', async linked => {
    m.customer.mockResolvedValue(linked);
    m.transaction.mockRejectedValueOnce(new Error('commit failed'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect((await post({ message: message('private', 'Есть ли доставка?') })).status).toBe(200);
    } finally {
      log.mockRestore();
    }
    expect(m.send).toHaveBeenCalledOnce();
    expect(m.send.mock.calls[0][2]).toContain('отправьте его ещё раз');
    expect(m.notify).not.toHaveBeenCalled();
  });

  it.each([null, customer])('routes an unknown command to help without making a lead (%j)', async linked => {
    m.customer.mockResolvedValue(linked);
    await post({ message: message('private', '/unknown') });
    expect(m.transaction).not.toHaveBeenCalled();
    expect(m.send.mock.calls[0][2]).toContain('Не удалось распознать команду');
    expect(m.send.mock.calls[0][3].reply_markup.inline_keyboard[0]).toEqual(expect.arrayContaining([
      expect.objectContaining({ callback_data: 'help' }),
    ]));
  });

  it('guides a guest using an old orders command to the Mini App profile', async () => {
    await post({ message: message('private', '/orders') });
    expect(m.transaction).not.toHaveBeenCalled();
    expect(m.send.mock.calls[0][3].reply_markup.inline_keyboard[0][0]).toMatchObject({
      web_app: { url: 'https://example.test/tg/profil' },
    });
  });

  it('keeps an old orders button usable for a guest', async () => {
    await post({ callback_query: { id: 'cq', from: { id: 42 }, message: message('private'), data: 'orders' } });
    expect(m.ack).toHaveBeenCalledWith('test', 'cq');
    expect(m.send.mock.calls[0][3].reply_markup.inline_keyboard[0][0]).toMatchObject({
      web_app: { url: 'https://example.test/tg/profil' },
    });
  });

  it('dispatches the new-arrivals button and preserves the message thread', async () => {
    await post({ callback_query: {
      id: 'cq', from: { id: 42 }, message: { ...message('private'), message_thread_id: 17 }, data: 'neu',
    } });
    expect(m.ack).toHaveBeenCalledWith('test', 'cq');
    expect(m.arrivals).toHaveBeenCalledWith(6);
    expect(m.rich).toHaveBeenCalledWith('test', expect.objectContaining({ chat_id: 42, message_thread_id: 17 }));
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it('guides a guest to write in chat when they tap the curator button', async () => {
    await post({ callback_query: { id: 'cq', from: { id: 42 }, message: message('private'), data: 'contact' } });
    expect(m.ack).toHaveBeenCalledWith('test', 'cq');
    expect(m.send.mock.calls[0][2]).toContain('напишите прямо здесь');
    expect(m.transaction).not.toHaveBeenCalled();
  });
});
