import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach,expect,it,vi} from 'vitest';
vi.mock('@/lib/db',()=>({query:async()=>({rows:[]})}));
vi.mock('@/app/(admin)/admin/einstellungen/zahlungen/actions',()=>({paymentSettingsSpeichernAction:async()=>({ok:true})}));
import {systemEinstellungenLaden} from '@/lib/db/system-einstellungen';
import {PaymentSettingsForm} from '@/app/(admin)/admin/einstellungen/zahlungen/client';
afterEach(()=>vi.unstubAllGlobals());
it('renders identical absolute webhook addresses on the server and first client render',async()=>{
 const settings={...await systemEinstellungenLaden(),payment_nowpayments_enabled:true,payment_kaspi_enabled:true};
 const props={settings,baseUrl:'https://configured.example.invalid'};
 const webhooks=(html:string)=>[...html.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map(match=>match[1].replace(/<[^>]*>/g,'')).filter(text=>text.includes('/api/'));
 vi.stubGlobal('window',undefined);const server=webhooks(renderToStaticMarkup(<PaymentSettingsForm {...props}/>));
 vi.stubGlobal('window',{location:{origin:'https://browser.example.invalid'}});const client=webhooks(renderToStaticMarkup(<PaymentSettingsForm {...props}/>));
 expect(server).toHaveLength(2);expect(server).toEqual(client);expect(server.every(url=>url.startsWith(props.baseUrl))).toBe(true);
});
