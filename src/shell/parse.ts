// kagesh's parser: words, '…' and "…" quotes, backslash escapes, ~ at the start of an unquoted word, pipes
// (a | b | c) and one > or >> redirection at the end. No variables or substitution: nothing here is ever
// evaluated as code.
import { HOME } from '../vfs/core';

export class ShellError extends Error { name = 'ShellError'; }

/** argv is the first command; pipe holds the commands after each |. */
export interface Parsed { argv: string[]; redirect?: { path: string; append: boolean }; pipe?: string[][] }

export function parse(line: string): Parsed {
  let words: string[] = [];
  const stages: string[][] = [];
  let redirect: Parsed['redirect'];
  let pending: { append: boolean } | null = null; // a > waiting for its file
  let word = '';
  let inWord = false;
  let quotedStart = false;

  const finish = () => {
    if (!inWord) return;
    const w = !quotedStart && (word === '~' || word.startsWith('~/')) ? HOME + word.slice(1) : word;
    if (pending) {
      if (redirect) throw new ShellError('only one redirection is supported');
      redirect = { path: w, append: pending.append };
      pending = null;
    } else words.push(w);
    word = ''; inWord = false; quotedStart = false;
  };

  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === ' ' || c === '\t') { finish(); continue; }
    if (c === '|') {
      finish();
      if (pending) throw new ShellError('syntax error: missing file after >');
      if (redirect) throw new ShellError('the redirection goes at the end, after the last |');
      if (line[i + 1] === '|' || words.length === 0) throw new ShellError('syntax error near |');
      stages.push(words); words = [];
      continue;
    }
    if (c === '>') {
      finish();
      if (pending || redirect) throw new ShellError('only one redirection is supported');
      const append = line[i + 1] === '>';
      if (append) i++;
      pending = { append };
      continue;
    }
    if (!inWord) { inWord = true; quotedStart = c === '"' || c === "'"; }
    if (c === "'") {
      const end = line.indexOf("'", i + 1);
      if (end < 0) throw new ShellError('unterminated quote');
      word += line.slice(i + 1, end);
      i = end;
    } else if (c === '"') {
      let j = i + 1;
      for (; j < line.length && line[j] !== '"'; j++) {
        if (line[j] === '\\' && (line[j + 1] === '"' || line[j + 1] === '\\')) j++;
        word += line[j];
      }
      if (j >= line.length) throw new ShellError('unterminated quote');
      i = j;
    } else if (c === '\\' && i + 1 < line.length) {
      word += line[++i];
    } else {
      word += c;
    }
  }
  finish();
  if (pending) throw new ShellError('syntax error: missing file after >');
  if (stages.length && words.length === 0) throw new ShellError('syntax error: a command is missing after |');
  const all = [...stages, words];
  const out: Parsed = { argv: all[0] };
  if (all.length > 1) out.pipe = all.slice(1);
  if (redirect) out.redirect = redirect;
  return out;
}
