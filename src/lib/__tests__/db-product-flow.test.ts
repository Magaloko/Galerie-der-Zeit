import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';
import { __setPoolForTesting } from '@/lib/db';
import { bildLoeschen, hauptbildSetzen } from '@/lib/db/bilder';
import { publishReviewedTelegramProduct } from '@/lib/telegram/product-publication';
import { produktAktualisieren } from '@/lib/db/produkte';
describe.skipIf(!testDbAvailable())('product publication and gallery on real PostgreSQL',()=>{
 beforeAll(async()=>{await setupTestSchema();__setPoolForTesting(getTestPool());});
 afterAll(async()=>{__setPoolForTesting(null);await teardownTestDb();});
 async function fixture(){
  const db=getTestPool()!;
  const category=(await db.query("INSERT INTO sebo.kategorien(name,slug) VALUES('Flow category',$1) RETURNING id",['flow-'+randomUUID()])).rows[0].id;
  const product=(await db.query("INSERT INTO sebo.produkte(name,slug,preis,kategorie_id,aktiv,b2c_mode,hauptbild_url) VALUES('Original',$1,120,$2,true,'visible','/first.jpg') RETURNING id",['flow-'+randomUUID(),category])).rows[0].id;
  const images=[];
  for(let index=0;index<3;index++)images.push((await db.query('INSERT INTO sebo.produktbilder(produkt_id,url,ist_hauptbild,sortierung) VALUES($1,$2,$3,$4) RETURNING id',[product,`/image-${index}.jpg`,index===0,index])).rows[0].id);
  return {db,product,images};
 }
 it('does not commit fields or hide a live product when the reviewed gallery changed',async()=>{
  const {db,product,images}=await fixture();
  await expect(publishReviewedTelegramProduct(product,images.slice(0,2),{name:'Changed',preis:999,aktiv:false,b2c_mode:'hidden'})).rejects.toThrow('Фото изменились');
  expect((await db.query('SELECT name,aktiv,b2c_mode FROM sebo.produkte WHERE id=$1',[product])).rows[0]).toEqual({name:'Original',aktiv:true,b2c_mode:'visible'});
 });
 it('publishes current fields and all three reviewed images atomically',async()=>{
  const {db,product,images}=await fixture();
  await publishReviewedTelegramProduct(product,images,{name:'Published vase',preis:999});
  expect((await db.query('SELECT name,preis::int AS preis,aktiv,b2c_mode FROM sebo.produkte WHERE id=$1',[product])).rows[0]).toEqual({name:'Published vase',preis:999,aktiv:true,b2c_mode:'visible'});
 });
 it('keeps the canonical main-photo URL consistent for legacy photos without variants',async()=>{
  const {db,product,images}=await fixture();await hauptbildSetzen(images[1],product);
  expect((await db.query('SELECT hauptbild_url FROM sebo.produkte WHERE id=$1',[product])).rows[0].hauptbild_url).toBe('/image-1.jpg');
 });
 it('selects a remaining main image after deletion and clears the cached URL after the last image',async()=>{
  const {db,product,images}=await fixture();
  for(let index=0;index<images.length;index++){
   await bildLoeschen(images[index]);
   expect((await db.query('SELECT hauptbild_url FROM sebo.produkte WHERE id=$1',[product])).rows[0].hauptbild_url).toBe(index<2?`/image-${index+1}.jpg`:null);
  }
 });
 it('updates primary-language catalog text after Telegram edits while preserving other translations',async()=>{
  const {db,product}=await fixture();
  await db.query('UPDATE sebo.produkte SET name_i18n=$2,kurzbeschreibung_i18n=$3,beschreibung_i18n=$4 WHERE id=$1',
   [product,{ru:'Старое имя',en:'English name'},{ru:'Старое краткое',de:'Deutsch kurz'},{ru:'Старое описание',en:'English description'}]);
  await produktAktualisieren(product,{name:'Новое имя',kurzbeschreibung:'Новое краткое',beschreibung:'Новое описание'});
  const row=(await db.query('SELECT name_i18n,kurzbeschreibung_i18n,beschreibung_i18n FROM sebo.produkte WHERE id=$1',[product])).rows[0];
  expect(row).toEqual({name_i18n:{ru:'Новое имя',en:'English name'},kurzbeschreibung_i18n:{ru:'Новое краткое',de:'Deutsch kurz'},beschreibung_i18n:{ru:'Новое описание',en:'English description'}});
 });
});
