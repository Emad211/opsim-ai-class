import { parseOutput, scoreDoc, cellMatches, COLUMNS } from "../src/lib/extract-scoring.ts";
let pass = 0, fail = 0;
const ok = (c: boolean, m: string, x: unknown = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}${c ? "" : "  " + JSON.stringify(x)}`); };
const exp = { license_no: "12640", license_date: "1397/05/18", mine_name: "سنگ آهن کوه اسبی", province: "خراسان جنوبی", holder_name: "گروه صنعتی پاپک پارسیان", mobile: "09382137065", landline: "2188322720", mineral: "مگنتیت", annual_extraction: 9300, avg_grade: 50 } as const;
const cols = COLUMNS.map((c) => c.key);

const md = `| شماره پروانه | تاریخ صدور | نام معدن | استان | دارنده | تلفن همراه | تلفن ثابت | ماده معدنی | استخراج سالیانه (تن) | عیار میانگین |
|---|---|---|---|---|---|---|---|---|---|
| ۱۲۶۴۰ | ۱۳۹۷/۵/۱۸ | سنگ‌آهن کوه اسبی | خراسان جنوبي | شرکت گروه صنعتی پاپک پارسیان | ۰۹۳۸۲۱۳۷۰۶۵ | 021-88322720 | مگنتیت (غیرپلاسری) | ۹,۳۰۰ | ۵۰٪ |`;
let p = parseOutput(md);
ok(p.format === "table" && p.rows.length === 1, "markdown table parsed", p);
let s = scoreDoc(p.rows, exp as any, cols);
ok(s.hits === 10, "all 10 cells correct with Persian digits/commas/%/dashes", s.correct);

const json = '```json\n[{"license_no":"12640","date":"1397/05/18","mine":"کوه اسبی","province":"خراسان جنوبی","holder":"گروه صنعتی پاپک پارسیان","mobile":"9382137065","tel":"02188322720","mineral_type":"Barite","annual_extraction":1700,"grade":null},{"license_no":"12640","mineral_type":"magnetite","annual_extraction":"9300","grade":"50"}]\n```';
p = parseOutput(json);
ok(p.format === "json" && p.rows.length === 2, "json array parsed", p);
s = scoreDoc(p.rows, exp as any, cols);
ok(s.correct.mineral && s.correct.annual_extraction && s.correct.avg_grade, "best row (iron mineral) chosen", s);

const csv = "license_no,province,cell-phone,tell-phone,mineral_type\n12640,خراسان جنوبی,9382137065,2188322720,مگنتیت";
s = scoreDoc(parseOutput(csv).rows, exp as any, cols);
ok(s.hits === 5, "CSV with employer headers parsed", s);

const kv = "**شماره پروانه:** 12640\n- استان: خراسان جنوبی\n- تلفن همراه: 09382137065\n- عیار: 50 درصد";
s = scoreDoc(parseOutput(kv).rows, exp as any, cols);
ok(s.hits === 4, "key: value lines parsed", s);

ok(parseOutput("متاسفم نمی‌توانم").format === "none", "prose → none");
ok(!cellMatches("number", "930", 9300), "wrong number rejected");
ok(!cellMatches("phone", "09382137000", "09382137065"), "wrong phone rejected");
ok(cellMatches("number", "", null), "empty expected + empty answer = correct");
ok(!cellMatches("text", "خراسان رضوی", "خراسان جنوبی"), "different province rejected");
ok(cellMatches("mineral", "Magnetite", "مگنتیت"), "English mineral name accepted");
ok(!cellMatches("mineral", "هماتیت", "مگنتیت"), "wrong iron mineral rejected");
ok(cellMatches("date", "18/05/1397", "1397/05/18"), "reversed date accepted");
ok(cellMatches("date", "۱۴۰۱۰۴۲۸", "1401/04/28"), "compact date without slashes accepted");
ok(!cellMatches("date", "14010429", "1401/04/28"), "wrong compact date rejected");
const amb = { ...exp, mobile: ["09132293325", "09123293225"], avg_grade: [46, 40] };
s = scoreDoc([{ ...p.rows[0], mobile: "09123293225", avg_grade: "40" }], amb as any, cols);
ok(s.correct.mobile === true && s.correct.avg_grade === true, "any listed reading of an ambiguous cell accepted", s.correct);
s = scoreDoc([{ ...p.rows[0], mobile: "09122293225", avg_grade: "45" }], amb as any, cols);
ok(s.correct.mobile === false && s.correct.avg_grade === false, "unlisted reading of an ambiguous cell rejected", s.correct);
console.log(`\n${pass} passed, ${fail} failed`);
