/* Einmal-Generator: erzeugt INSERT-SQL für den Sheet→Shop-Import.
 * Slug-Logik = src/lib/utils/slug.ts (Kyrillisch-Transliteration), nachgebildet.
 * Ausgabe: scripts/sheet-import.sql  (nicht committen; reiner Helper)
 */
const fs = require("fs");

const KYR = {а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ё:"yo",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"ts",ч:"ch",ш:"sh",щ:"sch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya",ә:"a",ғ:"g",қ:"k",ң:"n",ө:"o",ұ:"u",ү:"u",һ:"h",і:"i"};
function translit(s){let o="";for(const ch of s)o+=(KYR[ch]??ch);return o;}
function generateSlug(input){
  const base=translit(input.toLowerCase())
    .replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss")
    .replace(/é|è|ê|ë/g,"e").replace(/à|á|â|ã/g,"a").replace(/í|ì|î|ï/g,"i")
    .replace(/ó|ò|ô|õ/g,"o").replace(/ú|ù|û/g,"u").replace(/ñ/g,"n").replace(/ç/g,"c")
    .replace(/[^a-z0-9\s_-]/g,"").trim().replace(/[\s_]+/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"").slice(0,200);
  return base||"produkt";
}
// vorhandene Slugs im Shop (Kollisionen vermeiden)
const used=new Set(["zhemchug-akoyya-klassa-aaa","zhemchug-akoyya-klassa-aaa-y59n","ozherele-iz-zhemchuga-akoyya","entwurf-zg6m","chernovik-30-maya-0719"]);
function uniq(name){let s=generateSlug(name)||"produkt";let c=s,i=2;while(used.has(c)){c=`${s}-${i++}`;}used.add(c);return c;}

// [name, kategorie_id, preis_kzt, einkauf|null, era|null, verkauft]
const E=(w,c)=>({w,c});
const D=[
["Чайный набор Rosenthal Augarten",12,85000,E(137.50,"EUR"),"1950",true],
["Чайный набор Rosenthal Новая волна",12,360000,E(120,"EUR"),"2001",false],
["Royal Worcester (яичница)",12,38000,E(18,"EUR"),"1990",true],
["Часы Tissot",11,31500,E(35,"EUR"),"1970",true],
["Серьги миланские серебро/позолота",10,15550,E(12,"EUR"),"1960",true],
["Тарелка Rosenthal & Versace",12,50000,E(35,"EUR"),"1993",true],
["Тарелка Worcester",12,63000,E(21,"EUR"),null,true],
["Клипсы Pierre Lang",10,30000,E(25,"EUR"),null,false],
["Клипсы тяжёлые",10,15550,E(15,"EUR"),null,true],
["Клипсы золото",10,11000,E(10,"EUR"),null,true],
["Клипсы серебро",10,11000,E(10,"EUR"),null,true],
["Клипсы с шармами",10,59000,E(20,"EUR"),null,true],
["Подвеска с перламутром",10,39000,E(20,"EUR"),null,false],
["Серьги фиолетовые (франц. бренд)",10,29600,E(20,"EUR"),null,true],
["Клипсы бирюза + розовые камни",10,10000,E(10,"EUR"),null,true],
["Набор Tettau 1794",12,85000,E(55,"EUR"),null,false],
["Набор с разноцветными лепестками",12,90000,E(60,"EUR"),null,false],
["Набор на 2",12,78000,E(55,"EUR"),null,false],
["Часы Alpina бриллиантовые",11,220000,E(170,"EUR"),null,true],
["Приборы для Алуа",9,325000,E(260,"EUR"),null,true],
["Серьги с голубыми топазами",10,750000,E(650,"EUR"),null,true],
["10 клипсов (лот)",10,86500,E(320,"EUR"),null,false],
["Набор Worcester",12,103000,E(70,"EUR"),null,false],
["Часы Tissot",11,40000,E(25,"EUR"),null,false],
["Часы Favorit",11,48000,E(20,"EUR"),null,true],
["Золотые приборы 81 шт",9,299000,E(170,"EUR"),null,true],
["Приборы Christofle",9,642000,E(700,"EUR"),null,true],
["Тарелка Villeroy",12,45000,E(15,"EUR"),null,false],
["Приборы Zilmetta",9,39000,E(20,"EUR"),null,true],
["Приборы 1880г",9,80000,E(70,"EUR"),"1880",true],
["Hermes Тарелки",12,839000,E(830,"EUR"),null,true],
["Чайный набор Алуа",12,252000,E(220,"EUR"),"1920",true],
["Клипсы Тигр",10,59000,E(27,"EUR"),null,false],
["Серьги Калибри",10,86000,E(49,"EUR"),null,false],
["Бусы",10,25250,E(17,"EUR"),null,false],
["Клипсы синие в золоте",10,20200,E(12,"EUR"),null,false],
["Клипсы синие в серебре",10,39000,E(25,"EUR"),null,false],
["Часы D&G",11,130000,E(65,"EUR"),null,false],
["Часы D&G / Packed",11,140000,E(50,"EUR"),null,true],
["Клипсы пьер ланг с жемчугом",10,47000,null,null,true],
["Поднос Дарья",13,63000,E(45,"EUR"),"1950",true],
["Поднос Агентор",13,70000,E(45,"EUR"),null,false],
["Клипсы с голубыми и оранжевыми камнями",10,66000,null,null,true],
["Клипсы висячие жемчужины",10,39500,null,null,true],
["Алуа Кольцо голубое",10,110000,E(55000,"KZT"),null,true],
["Алуа кольцо изумруд",10,1550000,E(1072600,"KZT"),null,true],
["Кольца для салфеток",13,70000,E(70,"EUR"),null,false],
["Омега Де Вилле для Асем",11,362000,E(350,"EUR"),null,true],
["Английская бонбоньерка",12,32000,E(15,"EUR"),null,true],
["2 стакана фаберже Дархан",12,67500,E(120,"EUR"),null,true],
["Клипсы с жемчугом Германия",10,29000,null,null,true],
["Клипсы Италия Тоскана",10,51000,null,null,true],
["Auerhahn приборы",9,120000,E(60,"EUR"),null,false],
["Серьги Bijoux",10,150000,E(60,"EUR"),null,false],
["Цепь многослойная",10,70000,E(45,"EUR"),null,false],
["Подсвечник 1",2,54000,E(35,"EUR"),null,true],
["Ракушка с ножом для продажи",12,37000,E(20,"EUR"),null,true],
["Подсвечник 2 BMF",2,85000,E(40,"EUR"),null,false],
["Подсвечник бронзовый",2,110000,E(42,"EUR"),null,false],
["Серьги с перламутром висячие",10,65000,E(40,"EUR"),null,false],
["Серьги солнце луна",10,19000,E(20,"EUR"),null,true],
["Ожерелье змея",10,100000,E(35,"EUR"),null,false],
["Этажерка с тремя ракушками",12,49000,E(40,"EUR"),null,true],
["4 подстаканника",13,48000,E(25,"EUR"),null,false],
["Серебряный чайник сахарница и молочник",13,89000,E(80,"EUR"),null,false],
["Клипсы прямоугольные Анель",10,40500,null,null,true],
["Третья ракушка маслёнка",12,42000,E(20,"EUR"),null,false],
["Посеребренная чаша в форме листка",13,85000,E(53,"EUR"),null,false],
["Мороженицы с подносом",13,107000,E(66,"EUR"),null,false],
["Мраморная шкатулка",2,20000,E(19,"EUR"),null,false],
["Бокалы Фаберже box",12,134000,E(55,"EUR"),null,false],
["Хлебница",12,52000,E(20,"EUR"),null,false],
["Часы 2 штуки",11,29000,E(25,"EUR"),null,false],
["Две ракушки с рыбой",12,72500,E(50,"EUR"),null,false],
["Часы Ориоса на браслете",11,65000,E(18,"EUR"),null,false],
["Маслёнка классическая",12,39000,E(45,"EUR"),null,false],
["Часы черные OSCO",11,57000,E(45,"EUR"),null,false],
["Часы серые на змеином ремешке",11,28000,E(15,"EUR"),null,false],
["Часы черные с пантерой",11,58000,E(40,"EUR"),null,true],
["масленка подарок алуа",12,42000,E(20,"EUR"),null,true],
["sacharnisa Alua",12,69000,E(59,"EUR"),null,true],
];

const q=s=>"'"+String(s).replace(/'/g,"''")+"'";
const lines=[];
for(const [name,kat,preis,ek,era,v] of D){
  const slug=uniq(name);
  const metaParts=["'import','sheet-2026-05-31'"];
  if(ek) metaParts.push(`'einkauf', jsonb_build_object('wert', ${ek.w}, 'waehrung', ${q(ek.c)})`);
  const meta=`jsonb_build_object(${metaParts.join(", ")})`;
  const eraSql = era===null ? "NULL" : q(era);
  lines.push(`INSERT INTO sebo.produkte (name, slug, preis, waehrung, kategorie_id, era, verkauft, aktiv, lagerbestand, meta) VALUES (${q(name)}, ${q(slug)}, ${preis}, 'KZT', ${kat}, ${eraSql}, ${v}, false, 1, ${meta});`);
}
fs.writeFileSync("scripts/sheet-import.sql", lines.join("\n")+"\n");
console.log("Statements:", lines.length);
// Kategorie-Verteilung
const dist={};for(const r of D)dist[r[1]]=(dist[r[1]]||0)+1;
console.log("Kategorie-Verteilung:", JSON.stringify(dist));
console.log("Verkauft:", D.filter(r=>r[5]).length, "/ nicht:", D.filter(r=>!r[5]).length);
console.log("--- erste 2 ---\n"+lines.slice(0,2).join("\n"));
