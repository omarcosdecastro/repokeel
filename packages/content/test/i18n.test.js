/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  SUPPORTED_LANGUAGES, RECOMMENDED_TRANSLATIONS, renderLanguageSwitcher, renderTranslationDisclaimer,
  sourceDigest, scaffoldTranslation, stampTranslation, syncSwitchers, lintTranslations,
  detectPrimaryLanguage, parseMarker
} from '../src/i18n.js';
import { assembleReadme } from '../src/assembler.js';

const para = (sentence, n = 12) => Array.from({ length: n }, () => sentence).join(' ');
const EN = `# Demo\n\n> Charts from CSV files.\n\n${para('This tool turns the rows of your file into a chart, and it is fast for you to use with the data from your team.')}\n\n\`\`\`bash\nnpm test\n\`\`\`\n`;
const PT = `# Demo\n\n${para('Esta ferramenta não transforma as linhas em gráficos, mas você pode usar como quiser com os dados do seu time também.')}\n`;
const ids = (findings) => findings.map((f) => f.id);

test('i18n: English is the source; the recommended set covers the seven requested languages', () => {
  assert.strictEqual(SUPPORTED_LANGUAGES.en.default, true);
  assert.deepStrictEqual(RECOMMENDED_TRANSLATIONS, ['pt-BR', 'fr', 'es', 'de', 'zh-CN', 'ja', 'ko']);
  for (const code of RECOMMENDED_TRANSLATIONS) {
    assert.ok(SUPPORTED_LANGUAGES[code].native, code);
    assert.strictEqual(SUPPORTED_LANGUAGES[code].file, `README.${code}.md`);
    const note = renderTranslationDisclaimer(code);
    assert.match(note, /^> \[!NOTE\]\n> /);
    assert.ok(note.includes('[README.md](README.md)'), code);
    assert.ok(!/community/i.test(note), 'never claims a community maintains it');
  }
  assert.strictEqual(SUPPORTED_LANGUAGES['zh-CN'].native, '简体中文');
  assert.strictEqual(renderTranslationDisclaimer('en'), '');
});

test('i18n: the switcher is HTML, because GitHub prints Markdown inside a <div> as plain text', () => {
  const sw = renderLanguageSwitcher('en', ['en', 'pt-BR', 'ko']);
  assert.ok(sw.includes('<b>English</b>'));
  assert.ok(sw.includes('<a href="README.pt-BR.md">Português (Brasil)</a>'));
  assert.ok(sw.includes('<a href="README.ko.md">한국어</a>'));
  assert.ok(!sw.includes('**') && !sw.includes(']('));
  assert.strictEqual(renderLanguageSwitcher('en', ['en']), '');
  const readme = assembleReadme({ name: 'p', tagline: 't', currentLanguage: 'en', availableLanguages: ['en', 'pt-BR'] });
  assert.ok(readme.includes('<a href="README.pt-BR.md">'));
});

test('i18n: the source digest ignores the switcher, line endings and trailing spaces, not content', () => {
  const base = sourceDigest(EN);
  assert.strictEqual(sourceDigest(EN.replace(/\n/g, '\r\n').replace(/\.\n/g, '.   \n')), base);
  assert.strictEqual(sourceDigest(EN.replace('# Demo\n', `# Demo\n${renderLanguageSwitcher('en', ['en', 'fr'])}`)), base);
  assert.notStrictEqual(sourceDigest(EN.replace('fast', 'slow')), base);
});

test('i18n: a scaffold is pending until translated and stamped; English text cannot be stamped', () => {
  const scaffold = scaffoldTranslation(EN, 'pt-BR');
  assert.strictEqual(parseMarker(scaffold).sha, 'pending');
  const pending = lintTranslations({ 'README.md': EN, 'README.pt-BR.md': scaffold });
  assert.ok(ids(pending).includes('I18N_PENDING'));
  assert.strictEqual(pending.find((f) => f.id === 'I18N_PENDING').severity, 'error');
  assert.strictEqual(stampTranslation(scaffold, EN, 'pt-BR').ok, false);
  assert.strictEqual(stampTranslation(EN, EN, 'pt-BR').ok, false, 'an English copy is not a translation');

  assert.deepStrictEqual(stampTranslation('', EN, 'pt-BR'), { ok: false, reason: 'it is empty' });
  assert.strictEqual(stampTranslation(null, EN, 'pt-BR').ok, false);
  const halfDone =`${scaffold.split('\n').slice(0, 4).join('\n')}\n${PT}`;
  assert.deepStrictEqual(stampTranslation(halfDone, EN, 'pt-BR'), { ok: false, reason: 'it still holds the "not translated yet" notice' },
    'translated text that kept the notice is refused');
  const stamped = stampTranslation(PT, EN, 'pt-BR');
  assert.strictEqual(stamped.ok, true);
  const synced = { 'README.md': EN, 'README.pt-BR.md': stamped.text };
  Object.assign(synced, syncSwitchers(synced));
  assert.deepStrictEqual(lintTranslations(synced), []);

  synced['README.md'] = synced['README.md'].replace('fast', 'slow');
  assert.deepStrictEqual(ids(lintTranslations(synced)), ['I18N_STALE']);
});

test('i18n: sync links every README, replaces the pre-0.5 switcher, and lint sees what is missing', () => {
  const legacy = EN.replace('> Charts from CSV files.\n', '> Charts from CSV files.\n\n<div align="center">\n  **English** • [Português](README.pt-BR.md)\n</div>\n');
  const files = { 'README.md': legacy, 'README.pt-BR.md': PT, 'README.ja.md': PT };
  assert.ok(ids(lintTranslations(files)).includes('I18N_SWITCHER_INCOMPLETE'));
  const changed = syncSwitchers(files);
  assert.deepStrictEqual(Object.keys(changed).sort(), ['README.ja.md', 'README.md', 'README.pt-BR.md']);
  assert.ok(!changed['README.md'].includes('**English**'), 'legacy switcher removed');
  assert.strictEqual(changed['README.md'].split('<!-- repokeel:langs -->').length, 2, 'one switcher block');
  assert.ok(changed['README.ja.md'].includes('<b>日本語</b>'));
  const after = { ...files, ...changed };
  assert.ok(!ids(lintTranslations(after)).includes('I18N_SWITCHER_INCOMPLETE'));
  assert.ok(ids(lintTranslations(after)).includes('I18N_NO_MARKER'));
  assert.deepStrictEqual(syncSwitchers(after), {}, 'sync is idempotent');
});

test('i18n: detects the primary language and warns when README.md is not English', () => {
  const cases = {
    en: EN,
    'pt-BR': PT,
    es: para('Esta herramienta convierte las filas del archivo en gráficos y también puede usarse con los datos del equipo sin problemas.'),
    fr: para('Cet outil transforme les lignes du fichier en graphiques et vous pouvez les partager avec votre équipe dans le navigateur.'),
    de: para('Dieses Werkzeug macht aus den Zeilen der Datei ein Diagramm und ist für das Team mit den Daten sehr einfach zu nutzen.'),
    ja: para('このツールはファイルの行をグラフに変換します。チームのデータでもすぐに使えます。', 6),
    ko: para('이 도구는 파일의 행을 차트로 바꿉니다. 팀의 데이터로도 바로 사용할 수 있습니다.', 6),
    'zh-CN': para('这个工具把文件中的行转换成图表，团队的数据也可以直接使用。', 6)
  };
  for (const [lang, text] of Object.entries(cases)) assert.strictEqual(detectPrimaryLanguage(text).lang, lang, lang);
  assert.strictEqual(detectPrimaryLanguage('# Tiny\n\nToo short.').lang, null);
  const f = lintTranslations({ 'README.md': PT });
  assert.deepStrictEqual(ids(f), ['I18N_PRIMARY_NOT_ENGLISH']);
  assert.match(f[0].fixHint, /README\.pt-BR\.md/);
});
