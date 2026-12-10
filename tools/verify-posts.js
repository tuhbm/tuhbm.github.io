// 사용: node tools/verify-posts.js 2026-11-12
// 해당 날짜(YYYY-MM-DD)로 시작하는 글의 발행 전 점검: 본문 글자 수, <!-- more -->, 대표 이미지, 참고 링크, 볼드(**) 잔재
// 2026-12-04 v2 기준 추가: 참고 출처 2개 이상, 제목 35자 이하, 옛 고정 소제목 반복 금지, 상투 면책 문구 금지
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const day = process.argv[2];
if (!day) { console.log('날짜를 넣어 주세요 (예: 2026-11-12)'); process.exit(1); }

const dir = 'source/_posts';
const MIN_CHARS = 2000;
const MAX_TITLE = 35;
const OLD_HEADINGS = ['한눈에 요약', '무슨 일이 있었나', '나에게 미치는 영향', '용어 풀이', '자주 묻는 질문', '앞으로 지켜볼 것'];
const BOILERPLATE = /이 글은[^\n]{0,60}(정리한 것|정리했으며|소개한 것|정리했습니다)/;
let bad = 0, total = 0;

for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.md'))) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r/g, '');
  const parts = src.split(/^---\s*$/m);
  let meta;
  try { meta = yaml.load(parts[1]); } catch (e) { continue; }
  if (!meta || !String(meta.date instanceof Date ? meta.date.toISOString() : meta.date).startsWith(day)) continue;
  total++;

  const body = parts.slice(2).join('---');
  const chars = body.replace(/\s/g, '').length;
  const slug = f.replace(/\.md$/, '');
  const problems = [];
  if (chars < MIN_CHARS) problems.push(`본문 ${chars}자 (<${MIN_CHARS})`);
  if (!body.includes('<!-- more -->')) problems.push('more 분리선 없음');
  if (!fs.existsSync(`source/images/normal/${slug}.png`)) problems.push('대표 이미지 없음');
  // 참고 자료 섹션의 서로 다른 출처 링크 수(다음 기사 또는 공식 자료 URL)
  const refIdx = body.indexOf('## 참고 자료');
  const refs = refIdx < 0 ? [] : [...new Set((body.slice(refIdx).match(/\]\((https?:\/\/[^)\s]+)\)/g) || []))];
  if (refs.length < 2) problems.push(`참고 출처 ${refs.length}개 (2개 이상 필요)`);
  const title = String(meta.title || '');
  if ([...title].length > MAX_TITLE) problems.push(`제목 ${[...title].length}자 (>${MAX_TITLE})`);
  const oldH = OLD_HEADINGS.filter(h => new RegExp('^## ' + h + '\\s*$', 'm').test(body));
  if (oldH.length >= 4) problems.push(`옛 고정 소제목 ${oldH.length}개 반복`);
  const bp = body.match(BOILERPLATE);
  if (bp) problems.push('상투 면책 문구: ' + bp[0].slice(0, 30));
  // 코드 블록을 뺀 본문에 ** 가 남아 있는지(닫는 ** 가 문장부호+한글 조합이면 렌더 실패)
  const noCode = body.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
  const m = noCode.match(/\*\*[^*\n]*[%"')\]”’]\*\*[가-힣]/g);
  if (m) problems.push('볼드 경계 위험: ' + m[0]);
  // '~'가 한 문단(표는 한 칸)에 두 번 이상 있으면 marked가 취소선으로 바꾼다
  const tl = body.split(/\n|\|/).find(s => (s.replace(/\]\([^)]*\)/g, '').match(/(?<!\\)~/g) || []).length >= 2);
  if (tl) problems.push('물결표 취소선 위험: ' + tl.trim().slice(0, 40));

  if (problems.length) { bad++; console.log('✗', slug, '→', problems.join(' / ')); }
  else console.log('✓', slug, chars + '자');
}
console.log(`\n${day}: ${total}편 검사, 문제 ${bad}편`);
process.exit(bad ? 2 : 0);
