import winkNLP from "wink-nlp";
import englishModel from "wink-eng-lite-web-model";

const whitespace = /^\p{White_Space}*$/u;
const english = language => /^en(?:-|$)/i.test(language);
export const normalize = text => text.normalize("NFC").toLowerCase().replace(/[‘’]/g, "'");
let nlp;

function nextBoundary(source, offset) {
  return offset === source.length || !(source.charCodeAt(offset) >= 0xdc00 && source.charCodeAt(offset) <= 0xdfff);
}

export function validSpans(source, spans) {
  let previous = 0;
  return spans.length > 0 && spans.every(([start, end]) => {
    const valid = Number.isInteger(start) && Number.isInteger(end) && start >= previous &&
      end > start && end <= source.length && nextBoundary(source, start) && nextBoundary(source, end);
    previous = end;
    return valid;
  });
}

export function alignTokens(source, tokens) {
  const segments = [];
  let cursor = 0;
  for (const token of tokens) {
    if (!token.value) return {aligned:false, reason:"empty-token"};
    let start = cursor;
    // Use supplied spacing only if it matches the original UTF-16 slice.
    const hinted = cursor + token.gap.length;
    if (whitespace.test(token.gap) && source.slice(cursor, hinted) === token.gap &&
        source.startsWith(token.value, hinted)) start = hinted;
    else while (start < source.length && !source.startsWith(token.value, start) &&
                whitespace.test(source[start])) start++;
    if (!source.startsWith(token.value, start)) return {aligned:false, reason:"token-mismatch", offset:cursor};
    const end = start + token.value.length;
    segments.push({...token, gap:source.slice(cursor, start), start, end});
    cursor = end;
  }
  const trailing = source.slice(cursor);
  const reconstructed = segments.map(({gap, value}) => gap + value).join("") + trailing;
  if (!whitespace.test(trailing) || reconstructed !== source) return {aligned:false, reason:"lost-text", offset:cursor};
  return {aligned:true, segments, trailing, reconstructed};
}

export function align(source, language = "en") {
  if (!english(language)) return {aligned:false, reason:"language"};
  nlp ??= winkNLP(englishModel);
  const tokens = nlp.readDoc(source).tokens();
  const values = tokens.out(nlp.its.value);
  const gaps = tokens.out(nlp.its.precedingSpaces);
  const pos = tokens.out(nlp.its.pos);
  const lemmas = tokens.out(nlp.its.lemma);
  return alignTokens(source, values.map((value, i) => ({
    value, gap:gaps[i] || "", pos:pos[i], lemma:normalize(lemmas[i] || value),
  })));
}

export function atSpans(source, spans, alignment) {
  if (!alignment.aligned) return {aligned:false, reason:alignment.reason};
  if (!validSpans(source, spans)) return {aligned:false, reason:"invalid-span"};
  const parts = spans.map(([start, end]) => alignment.segments.filter(token =>
    token.start >= start && token.end <= end && !whitespace.test(token.value)));
  if (!parts.every((part, i) => part[0]?.start === spans[i][0] && part.at(-1)?.end === spans[i][1])) {
    return {aligned:false, reason:"token-boundary"};
  }
  const tokens = parts.flat();
  return {aligned:true, lemma:tokens.map(token => token.lemma).join(" "), pos:tokens[0].pos, tokens};
}

export const phrasePatterns = [
  ["figure", "out"], ["take", "off"], ["look", "up"], ["turn", "down"], ["give", "up"],
  ["put", "off"], ["bring", "up"], ["carry", "out"], ["pick", "up"],
];
const gappable = new Set(["it", "them", "this", "that", "him", "her", "me", "us", "you"]);
export function detectPhrases(alignment) {
  if (!alignment.aligned) return [];
  const tokens = alignment.segments.filter(token => !whitespace.test(token.value));
  const found = [];
  for (let i = 0; i < tokens.length; i++) {
    const verb = tokens[i];
    if (verb.pos !== "VERB") continue;
    for (const [root, particle] of phrasePatterns) {
      if (verb.lemma !== root) continue;
      const adjacent = tokens[i+1], distant = tokens[i+2];
      const end = adjacent?.lemma === particle ? adjacent
        : gappable.has(adjacent?.lemma) && distant?.lemma === particle ? distant : null;
      if (end) found.push({lemma:root + " " + particle, spans:end === adjacent
        ? [[verb.start, end.end]] : [[verb.start, verb.end], [end.start, end.end]]});
    }
  }
  return found;
}
