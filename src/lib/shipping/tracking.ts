import type { SaveOrderShipmentInput, ShipmentCarrier } from './types';

export function normalizeShipmentTracking(input: Pick<SaveOrderShipmentInput,'trackingNumber'|'trackingUrl'|'carrier'>): {
  carrier: ShipmentCarrier; trackingNumber: string; trackingUrl: string;
} {
  const carrier=input.carrier ?? 'austrian_post';
  if(carrier!=='austrian_post'&&carrier!=='other')throw new Error('Выберите перевозчика');
  if(typeof input.trackingNumber!=='string')throw new Error('Укажите трек-номер');
  let trackingNumber=input.trackingNumber.trim();
  if(carrier==='austrian_post'){
    trackingNumber=trackingNumber.replace(/\s+/g,'').toUpperCase();
    if(!/^[A-Z0-9]{6,40}$/.test(trackingNumber))throw new Error('Проверьте трек-номер Österreichische Post');
  }else if(trackingNumber.length<3||trackingNumber.length>100||/[<>\u0000-\u001f\u007f]/.test(trackingNumber)){
    throw new Error('Проверьте трек-номер');
  }
  const raw=input.trackingUrl?.trim() ?? '';
  let trackingUrl:string;
  if(raw){
    if(raw.length>2048||/[\u0000-\u001f\u007f]/.test(raw))throw new Error('Укажите корректную HTTPS-ссылку отслеживания');
    let url:URL;
    try{url=new URL(raw)}catch{throw new Error('Укажите корректную HTTPS-ссылку отслеживания')}
    if(url.protocol!=='https:'||url.username||url.password)throw new Error('Укажите корректную HTTPS-ссылку отслеживания');
    trackingUrl=url.href;
  }else{
    if(carrier==='other')throw new Error('Для другого перевозчика укажите HTTPS-ссылку отслеживания');
    const url=new URL('https://www.post.at/v2/tnt/sendungssuche');
    url.searchParams.set('snr',trackingNumber);
    trackingUrl=url.href;
  }
  return {carrier,trackingNumber,trackingUrl};
}

export function shipmentCarrierLabel(carrier:string|null|undefined):string {
  return carrier==='austrian_post'?'Österreichische Post':'Другой перевозчик';
}
