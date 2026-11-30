/**
 * @fileoverview RepoKeel multilingual READMEs: English is the source, translations are separate
 * files that record which English text they translate, and one HTML switcher links them all.
 * RepoKeel never machine-translates and never labels an English copy as a translation.
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */

import crypto from 'node:crypto';

/** Language catalog with endonyms. BCP 47 tags, as GitHub repositories name README variants. */
export const SUPPORTED_LANGUAGES = {
  'en': { name: 'English', native: 'English', file: 'README.md', default: true },
  'pt-BR': { name: 'Portuguese (Brazil)', native: 'Português (Brasil)', file: 'README.pt-BR.md' },
  'fr': { name: 'French', native: 'Français', file: 'README.fr.md' },
  'es': { name: 'Spanish', native: 'Español', file: 'README.es.md' },
  'de': { name: 'German', native: 'Deutsch', file: 'README.de.md' },
  // Simplified Chinese: the script of mainland China, the largest Chinese-reading developer and AI community.
  'zh-CN': { name: 'Chinese (Simplified)', native: '简体中文', file: 'README.zh-CN.md' },
  'ja': { name: 'Japanese', native: '日本語', file: 'README.ja.md' },
  'ko': { name: 'Korean', native: '한국어', file: 'README.ko.md' }
};

/** The translations RepoKeel suggests for a public repository, in switcher order. English stays the source. */
export const RECOMMENDED_TRANSLATIONS = ['pt-BR', 'fr', 'es', 'de', 'zh-CN', 'ja', 'ko'];

/** Localized canonical section headings. */
export const LOCALIZED_HEADINGS = {
  'en': { why: 'Why', quickStart: 'Quick Start', whatItDoes: 'What It Does', architecture: 'Architecture', usage: 'Usage', configuration: 'Configuration', status: 'Status & Limitations', documentation: 'Documentation', contributing: 'Contributing', license: 'License' },
  'pt-BR': { why: 'Por Que', quickStart: 'Início Rápido', whatItDoes: 'O Que Ele Faz', architecture: 'Arquitetura', usage: 'Uso', configuration: 'Configuração', status: 'Status e Limitações', documentation: 'Documentação', contributing: 'Como Contribuir', license: 'Licença' },
  'fr': { why: 'Pourquoi', quickStart: 'Démarrage rapide', whatItDoes: 'Ce que fait le projet', architecture: 'Architecture', usage: 'Utilisation', configuration: 'Configuration', status: 'État et limites', documentation: 'Documentation', contributing: 'Contribuer', license: 'Licence' },
  'es': { why: 'Por Qué', quickStart: 'Inicio Rápido', whatItDoes: 'Qué Hace', architecture: 'Arquitectura', usage: 'Uso', configuration: 'Configuración', status: 'Estado y Limitaciones', documentation: 'Documentación', contributing: 'Cómo Contribuir', license: 'Licencia' },
  'de': { why: 'Warum', quickStart: 'Schnellstart', whatItDoes: 'Was es tut', architecture: 'Architektur', usage: 'Verwendung', configuration: 'Konfiguration', status: 'Status und Grenzen', documentation: 'Dokumentation', contributing: 'Mitwirken', license: 'Lizenz' },
  'zh-CN': { why: '为什么选择', quickStart: '快速开始', whatItDoes: '功能介绍', architecture: '架构设计', usage: '使用指南', configuration: '配置选项', status: '状态与局限性', documentation: '文档索引', contributing: '贡献指南', license: '开源协议' },
  'ja': { why: 'なぜ', quickStart: 'クイックスタート', whatItDoes: 'できること', architecture: 'アーキテクチャ', usage: '使い方', configuration: '設定', status: '状況と制限', documentation: 'ドキュメント', contributing: 'コントリビュート', license: 'ライセンス' },
  'ko': { why: '왜', quickStart: '빠른 시작', whatItDoes: '하는 일', architecture: '아키텍처', usage: '사용법', configuration: '설정', status: '상태와 한계', documentation: '문서', contributing: '기여하기', license: '라이선스' }
};

const NOTICES = {
  'pt-BR': 'Esta página é uma tradução do README em inglês ([README.md](README.md)). Se as duas versões divergirem, vale o README em inglês.',
  'fr': 'Cette page est une traduction du README anglais ([README.md](README.md)). En cas de divergence, le README anglais fait foi.',
  'es': 'Esta página es una traducción del README en inglés ([README.md](README.md)). Si ambas versiones difieren, prevalece el README en inglés.',
  'de': 'Diese Seite ist eine Übersetzung der englischen README ([README.md](README.md)). Bei Abweichungen gilt die englische README.',
  'zh-CN': '本页是英文 README（[README.md](README.md)）的翻译。如两者不一致，以英文 README 为准。',
  'ja': 'このページは英語版 README（[README.md](README.md)）の翻訳です。内容が異なる場合は英語版が優先されます。',
  'ko': '이 페이지는 영어 README([README.md](README.md))의 번역본입니다. 두 내용이 다를 경우 영어 README가 우선합니다.'
};

const SWITCH_OPEN = '<!-- repokeel:langs -->';
const SWITCH_CLOSE = '<!-- /repokeel:langs -->';
function switchSpan(text) {
  const start = text.indexOf(SWITCH_OPEN);
  if (start < 0) return null;
  const close = text.indexOf(SWITCH_CLOSE, start + SWITCH_OPEN.length);
  if (close < 0) return null;
  const end = close + SWITCH_CLOSE.length;
  return [start, end + Number(text[end] === '\n')];
}

// Before 0.5.0 RepoKeel wrote a one-line list of Markdown links inside a centered div.
function legacySwitchSpan(text) {
  const lines = text.split('\n');
  const open = '<div align="center">';
  let offset = 0;
  for (let i = 0; i + 2 < lines.length; i++) {
    const line = lines[i].trimEnd();
    if (line.endsWith(open) && /\]\(README(?:\.[\w-]+)?\.md\)/.test(lines[i + 1]) &&
        lines[i + 2].startsWith('</div>')) {
      const start = offset + line.length - open.length;
      const end = offset + lines[i].length + lines[i + 1].length + 2 + '</div>'.length;
      return [start, end + Number(text[end] === '\n')];
    }
    offset += lines[i].length + 1;
  }
  return null;
}

function replaceSpan(text, span, value = '') {
  return span ? text.slice(0, span[0]) + value + text.slice(span[1]) : text;
}

const MARKER = /<!-- repokeel:translation lang=([\w-]+) source=(\S+) source-sha256=([0-9a-f]{64}|pending) -->/;
const PENDING_TAG = '<!-- repokeel:pending -->';
const VARIANT_FILE = /^README\.([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)\.md$/;

export const fileFor = (code) => (SUPPORTED_LANGUAGES[code]?.file || (code === 'en' ? 'README.md' : `README.${code}.md`));
export const langOfFile = (file) => (file === 'README.md' ? 'en' : (VARIANT_FILE.exec(file) || [])[1] || null);

/**
 * The language switcher as HTML, so GitHub renders the links (Markdown inside a <div> stays literal).
 * @param {string} currentLang
 * @param {string[]} availableLangs
 * @returns {string} empty when only one language exists
 */
export function renderLanguageSwitcher(currentLang, availableLangs = ['en']) {
  if (!availableLangs || availableLangs.length <= 1) return '';
  const pills = availableLangs.map((code) => {
    const label = SUPPORTED_LANGUAGES[code]?.native || code;
    return code === currentLang ? `<b>${label}</b>` : `<a href="${fileFor(code)}">${label}</a>`;
  });
  return `${SWITCH_OPEN}\n<p align="center">${pills.join(' · ')}</p>\n${SWITCH_CLOSE}\n`;
}

/**
 * The note at the top of a translation. It says what is true: this is a translation, English wins.
 * @param {string} langCode
 * @returns {string}
 */
export function renderTranslationDisclaimer(langCode) {
  if (langCode === 'en') return '';
  const text = NOTICES[langCode] || 'This page is a translation of the English README ([README.md](README.md)). If the two differ, the English README is correct.';
  return `> [!NOTE]\n> ${text}\n`;
}

/** Removes the switcher so that relinking languages never makes a translation look stale. */
function withoutSwitcher(md) {
  const text = String(md || '');
  const rest = replaceSpan(text, switchSpan(text));
  return replaceSpan(rest, legacySwitchSpan(rest));
}

/**
 * Fingerprint of the English README that a translation was made from.
 * @param {string} englishMd
 * @returns {string} sha256 hex
 */
export function sourceDigest(englishMd) {
  const norm = withoutSwitcher(englishMd).replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return crypto.createHash('sha256').update(norm, 'utf8').digest('hex');
}

export function translationMarker(lang, sha) {
  return `<!-- repokeel:translation lang=${lang} source=README.md source-sha256=${sha} -->`;
}

/** @returns {{lang: string, source: string, sha: string} | null} */
export function parseMarker(md) {
  const m = MARKER.exec(String(md || ''));
  return m ? { lang: m[1], source: m[2], sha: m[3] } : null;
}

/** Replaces the switcher, or inserts it after the title paragraph when the file has none. */
export function replaceSwitcher(md, block) {
  const text = String(md || '');
  const span = switchSpan(text) || legacySwitchSpan(text);
  if (span) return replaceSpan(text, span, block);
  const lines = text.split('\n');
  const h1 = lines.findIndex((l) => /^# \S/.test(l));
  if (h1 === -1) return `${block}\n${text}`;
  let at = h1 + 1;
  while (at < lines.length && !lines[at].trim()) at++;
  while (at < lines.length && lines[at].trim()) at++;
  lines.splice(at, 0, '', block.trimEnd());
  return lines.join('\n');
}

/**
 * A translation file that is honest before anyone translates it: it says it is pending, and
 * `i18n check` blocks it from being shared until it is translated and stamped.
 * @param {string} englishMd
 * @param {string} lang
 * @returns {string}
 */
export function scaffoldTranslation(englishMd, lang) {
  return [
    translationMarker(lang, 'pending'),
    PENDING_TAG,
    '> [!WARNING]',
    `> Not translated yet. This file still holds the English text. Translate it into ${SUPPORTED_LANGUAGES[lang]?.name || lang}, delete these three lines, then run \`repokeel i18n stamp ${lang}\`.`,
    '',
    renderTranslationDisclaimer(lang),
    withoutSwitcher(englishMd).replace(/^\uFEFF/, '')
  ].join('\n');
}

/**
 * Records that a translation matches the current English README.
 * @returns {{ok: true, text: string} | {ok: false, reason: string}}
 */
export function stampTranslation(translatedMd, englishMd, lang) {
  const text = String(translatedMd || '');
  if (!text.replace(MARKER, '').trim()) return { ok: false, reason: 'it is empty' };
  if (text.includes(PENDING_TAG)) return { ok: false, reason: 'it still holds the "not translated yet" notice' };
  const detected = detectPrimaryLanguage(text);
  if (lang !== 'en' && detected.lang === 'en') return { ok: false, reason: 'its text still reads as English' };
  const marker = translationMarker(lang, sourceDigest(englishMd));
  return { ok: true, text: MARKER.test(text) ? text.replace(MARKER, marker) : `${marker}\n${text}` };
}

const STOP = {
  en: ['the', 'and', 'of', 'to', 'is', 'that', 'it', 'for', 'with', 'you', 'this', 'are', 'be', 'from', 'or', 'by', 'your'],
  'pt-BR': ['não', 'com', 'uma', 'os', 'das', 'dos', 'você', 'mais', 'como', 'ao', 'pelo', 'também', 'são', 'está', 'isso', 'em', 'seu'],
  es: ['el', 'los', 'las', 'del', 'con', 'una', 'por', 'más', 'cómo', 'también', 'son', 'está', 'esto', 'puede', 'sin', 'usted', 'y'],
  fr: ['le', 'les', 'des', 'est', 'et', 'une', 'pour', 'dans', 'pas', 'vous', 'avec', 'sur', 'du', 'ce', 'qui', 'au', 'sont'],
  de: ['der', 'die', 'und', 'das', 'ist', 'nicht', 'mit', 'ein', 'eine', 'für', 'auf', 'den', 'sie', 'zu', 'von', 'wird', 'oder']
};

/**
 * Guesses the language of a Markdown page from its prose (code, links and HTML removed).
 * @param {string} md
 * @returns {{lang: string|null, words: number}} lang is null when there is too little prose
 */
export function detectPrimaryLanguage(md) {
  const prose = String(md || '')
    .replace(/^(```|~~~)[\s\S]*?^\1/gm, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\]\([^)]*\)/g, ']')
    .replace(/https?:\/\/\S+/g, ' ');
  const letters = (prose.match(/\p{L}/gu) || []).length;
  if (letters >= 100) {
    const share = (re) => (prose.match(re) || []).length / letters;
    if (share(/\p{Script=Hangul}/gu) > 0.3) return { lang: 'ko', words: letters };
    if (share(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu) > 0.1) return { lang: 'ja', words: letters };
    if (share(/\p{Script=Han}/gu) > 0.3) return { lang: 'zh-CN', words: letters };
  }
  const words = prose.toLowerCase().match(/\p{L}+/gu) || [];
  if (words.length < 50) return { lang: null, words: words.length };
  let best = null; let bestHits = 0;
  for (const [lang, list] of Object.entries(STOP)) {
    const set = new Set(list);
    const hits = words.filter((w) => set.has(w)).length;
    if (hits > bestHits) { best = lang; bestHits = hits; }
  }
  return { lang: bestHits / words.length >= 0.03 ? best : null, words: words.length };
}

/** Language codes present, English first, then the recommended order, then the rest. */
export function presentLanguages(files) {
  const codes = files.map(langOfFile).filter(Boolean);
  const order = ['en', ...RECOMMENDED_TRANSLATIONS];
  return [...new Set(codes)].sort((a, b) => {
    const ia = order.indexOf(a); const ib = order.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
  });
}

/**
 * Rewrites the switcher in every README variant so each one links all the others.
 * @param {Record<string,string>} readmes file name to content
 * @returns {Record<string,string>} only the files whose content changed
 */
export function syncSwitchers(readmes) {
  const langs = presentLanguages(Object.keys(readmes));
  const changed = {};
  for (const [file, text] of Object.entries(readmes)) {
    const next = langs.length > 1 ? replaceSwitcher(text, renderLanguageSwitcher(langOfFile(file), langs)) : replaceSpan(text, switchSpan(text));
    if (next !== text) changed[file] = next;
  }
  return changed;
}

function finding(id, severity, title, message, fixHint, evidencePath) {
  return { id, layer: 'content', severity, title, message, fixHint, evidencePath, autoFixable: id === 'I18N_SWITCHER_INCOMPLETE' };
}

/**
 * Checks README translations: pending or stale text, missing markers, switchers that miss a
 * language, and a primary README that is not in English.
 * @param {Record<string,string>} readmes file name to content, README.md included
 * @returns {object[]}
 */
export function lintTranslations(readmes) {
  const out = [];
  const english = readmes['README.md'];
  if (english == null) return out;
  const primary = detectPrimaryLanguage(english);
  if (primary.lang && primary.lang !== 'en') {
    const name = SUPPORTED_LANGUAGES[primary.lang]?.name || primary.lang;
    out.push(finding('I18N_PRIMARY_NOT_ENGLISH', 'warning', 'README.md is not in English',
      `README.md reads as ${name}. GitHub search, most visitors and most AI tools start from English.`,
      `Move this text to ${fileFor(primary.lang)}, write README.md in English, then run \`repokeel i18n sync\`. Keep it only if the project serves one language community.`, 'README.md'));
  }
  const variants = Object.keys(readmes).filter((f) => f !== 'README.md' && VARIANT_FILE.test(f));
  const digest = sourceDigest(english);
  for (const file of variants) {
    const lang = langOfFile(file);
    const text = readmes[file];
    if (!SUPPORTED_LANGUAGES[lang]) {
      out.push(finding('I18N_UNKNOWN_LANG', 'info', 'Language RepoKeel does not know', `${file} uses the tag ${lang}; the switcher shows the raw tag.`, 'Use a BCP 47 tag such as pt-BR, zh-CN or ko.', file));
    }
    const marker = parseMarker(text);
    if (!marker) {
      out.push(finding('I18N_NO_MARKER', 'info', 'Translation without a source marker', `${file} does not record which English text it translates, so nobody can tell when it falls behind.`, `Check that it matches README.md, then run \`repokeel i18n stamp ${lang}\`.`, file));
    } else if (marker.sha === 'pending' || text.includes(PENDING_TAG)) {
      out.push(finding('I18N_PENDING', 'error', 'Translation not done', `${file} still holds the English text under a "not translated yet" notice.`, `Translate it, delete the notice, then run \`repokeel i18n stamp ${lang}\`; or delete the file.`, file));
    } else if (marker.sha !== digest) {
      out.push(finding('I18N_STALE', 'warning', 'Translation behind the English README', `README.md changed after ${file} was stamped, so readers of that language see older text.`, `Update the changed parts, then run \`repokeel i18n stamp ${lang}\`.`, file));
    } else if (marker.lang !== lang) {
      out.push(finding('I18N_MARKER_MISMATCH', 'warning', 'Marker names another language', `${file} carries a marker for ${marker.lang}.`, `Run \`repokeel i18n stamp ${lang}\` after you check the text.`, file));
    }
  }
  if (variants.length) {
    const all = ['README.md', ...variants];
    for (const file of all) {
      const missing = all.filter((other) => other !== file && !readmes[file].includes(`href="${other}"`) && !readmes[file].includes(`](${other})`));
      if (missing.length) {
        out.push(finding('I18N_SWITCHER_INCOMPLETE', 'warning', 'Language switcher misses a language', `${file} does not link ${missing.slice(0, 4).join(', ')}.`, 'Run `repokeel i18n sync` to rewrite the switcher in every README.', file));
      }
    }
  }
  return out;
}
