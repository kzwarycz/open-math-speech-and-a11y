// SPDX-FileCopyrightText: 2026 LogicLoom Kamil Zwarycz
// SPDX-License-Identifier: Apache-2.0
/**
 * Deterministic LaTeX (KaTeX subset) to spoken Polish.
 *
 * Zero network, zero LLM: a small tokenizer plus a recursive-descent
 * parser that walks the expression once and emits Polish words. The output
 * is meant for a speech engine (on-device TTS now, pre-rendered audio
 * later), so it favours unambiguous phrasing over brevity: compound
 * fractions, roots, exponents and subscripts get an explicit spoken end
 * marker ("koniec ułamka") so a listener can tell where they stop.
 *
 * "Atomic" operands (a single number, letter or Greek letter, optionally
 * signed) are read without end markers: "1 przez 2", "x do potęgi n".
 *
 * Malformed input never throws: unknown commands degrade to their name and
 * unbalanced groups simply end at end of input.
 */

type Token =
  | { kind: 'cmd'; value: string }
  | { kind: 'num'; value: string }
  | { kind: 'letter'; value: string }
  | { kind: 'open' }
  | { kind: 'close' }
  | { kind: 'sup' }
  | { kind: 'sub' }
  | { kind: 'op'; value: string }
  | { kind: 'raw'; value: string };

interface Spoken {
  text: string;
  /** Single number / letter / symbol: safe to read without an end marker. */
  atomic: boolean;
}

const GREEK: Record<string, string> = {
  alpha: 'alfa', beta: 'beta', gamma: 'gamma', delta: 'delta', epsilon: 'epsilon',
  varepsilon: 'epsilon', zeta: 'dzeta', eta: 'eta', theta: 'theta', vartheta: 'theta',
  iota: 'jota', kappa: 'kappa', lambda: 'lambda', mu: 'mi', nu: 'ni', xi: 'ksi',
  pi: 'pi', rho: 'ro', sigma: 'sigma', tau: 'tau', upsilon: 'ypsilon', phi: 'fi',
  varphi: 'fi', chi: 'chi', psi: 'psi', omega: 'omega',
  Gamma: 'gamma', Delta: 'delta', Theta: 'theta', Lambda: 'lambda', Xi: 'ksi',
  Pi: 'pi', Sigma: 'sigma', Phi: 'fi', Psi: 'psi', Omega: 'omega',
};

/** Spoken symbols and relations (commands without arguments). */
const SYMBOLS: Record<string, string> = {
  cdot: 'razy', times: 'razy', div: 'podzielić przez', pm: 'plus minus', mp: 'minus plus',
  le: 'jest mniejsze lub równe', leq: 'jest mniejsze lub równe', leqslant: 'jest mniejsze lub równe',
  ge: 'jest większe lub równe', geq: 'jest większe lub równe', geqslant: 'jest większe lub równe',
  neq: 'jest różne od', ne: 'jest różne od', approx: 'w przybliżeniu równa się',
  equiv: 'jest tożsamościowo równe', sim: 'jest podobny do', cong: 'jest przystający do',
  in: 'należy do', notin: 'nie należy do', subset: 'zawiera się w', subseteq: 'zawiera się w',
  supset: 'zawiera', cup: 'suma', cap: 'część wspólna', setminus: 'minus', emptyset: 'zbiór pusty',
  varnothing: 'zbiór pusty', infty: 'nieskończoność', to: 'dąży do', rightarrow: 'dąży do',
  Rightarrow: 'wynika', implies: 'wynika', Leftrightarrow: 'wtedy i tylko wtedy, gdy',
  iff: 'wtedy i tylko wtedy, gdy', land: 'i', wedge: 'i', lor: 'lub', vee: 'lub', neg: 'nie',
  forall: 'dla każdego', exists: 'istnieje', perp: 'jest prostopadłe do',
  parallel: 'jest równoległe do', angle: 'kąt', triangle: 'trójkąt', circ: 'stopni',
  degree: 'stopni', ldots: 'i tak dalej', cdots: 'i tak dalej', dots: 'i tak dalej',
  '%': 'procent', partial: 'pochodna cząstkowa', nabla: 'nabla', prime: 'prim',
};

/** Functions that read their next operand as an argument. */
const FUNCTIONS: Record<string, string> = {
  sin: 'sinus', cos: 'cosinus', tan: 'tangens', tg: 'tangens', cot: 'cotangens',
  ctg: 'cotangens', arcsin: 'arcus sinus', arccos: 'arcus cosinus', arctan: 'arcus tangens',
  arctg: 'arcus tangens', exp: 'eksponens', max: 'maksimum', min: 'minimum',
};

const NUMBER_SETS: Record<string, string> = {
  R: 'zbioru liczb rzeczywistych',
  N: 'zbioru liczb naturalnych',
  Z: 'zbioru liczb całkowitych',
  Q: 'zbioru liczb wymiernych',
  C: 'zbioru liczb zespolonych',
};

const ORDINAL_GENITIVE: Record<string, string> = {
  '2': 'drugiego', '3': 'trzeciego', '4': 'czwartego', '5': 'piątego', '6': 'szóstego',
  '7': 'siódmego', '8': 'ósmego', '9': 'dziewiątego', '10': 'dziesiątego',
};

/** Commands that produce no speech. */
const SILENT = new Set([
  ',', ';', ':', '!', ' ', 'quad', 'qquad', 'left', 'right', 'displaystyle', 'textstyle',
  'limits', 'nolimits', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr',
]);

/** Commands whose single argument is read as raw prose. */
const TEXT_COMMANDS = new Set(['text', 'textrm', 'textbf', 'textit', 'mathrm', 'operatorname', 'mbox']);

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '\\') {
      const rest = src.slice(i + 1);
      const word = /^[A-Za-z]+/.exec(rest);
      if (word) {
        out.push({ kind: 'cmd', value: word[0] });
        i += 1 + word[0].length;
        if (TEXT_COMMANDS.has(word[0]) || word[0] === 'mathbb') {
          // Keep the argument verbatim (spaces matter in \text{...}).
          let j = i;
          while (j < src.length && /\s/.test(src[j]!)) j++;
          if (src[j] === '{') {
            let depth = 1;
            let k = j + 1;
            while (k < src.length && depth > 0) {
              if (src[k] === '{') depth++;
              else if (src[k] === '}') depth--;
              if (depth > 0) k++;
            }
            out.push({ kind: 'raw', value: src.slice(j + 1, k) });
            i = Math.min(k + 1, src.length);
          }
        }
      } else if (rest.length > 0) {
        out.push({ kind: 'cmd', value: rest[0]! });
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    if (/[0-9]/.test(c)) {
      let num = '';
      let j = i;
      while (j < src.length) {
        if (/[0-9]/.test(src[j]!)) {
          num += src[j];
          j++;
        } else if (src.startsWith('{,}', j) && /[0-9]/.test(src[j + 3] ?? '')) {
          num += ',';
          j += 3;
        } else if (src[j] === '.' && /[0-9]/.test(src[j + 1] ?? '')) {
          num += ',';
          j++;
        } else {
          break;
        }
      }
      out.push({ kind: 'num', value: num });
      i = j;
      continue;
    }
    if (/[A-Za-z]/.test(c)) out.push({ kind: 'letter', value: c });
    else if (c === '{') out.push({ kind: 'open' });
    else if (c === '}') out.push({ kind: 'close' });
    else if (c === '^') out.push({ kind: 'sup' });
    else if (c === '_') out.push({ kind: 'sub' });
    else out.push({ kind: 'op', value: c });
    i++;
  }
  return out;
}

function join(parts: string[]): string {
  return parts
    .filter((p) => p.length > 0)
    .join(' ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*,/g, ',')
    .replace(/,(\s*\.)/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function degreesWord(base: string): string {
  if (!/^[0-9]+$/.test(base)) return 'stopni';
  const n = Number(base);
  if (n === 1) return 'stopień';
  const last = n % 10;
  const lastTwo = n % 100;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'stopnie';
  return 'stopni';
}

class Parser {
  private pos = 0;
  private absOpen = false;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private next(): Token | undefined {
    return this.tokens[this.pos++];
  }

  /** Parse a sequence until a closing brace (consumed) or end of input. */
  parseSequence(context: { inLimit?: boolean; stopAtClose?: boolean } = {}): Spoken {
    const parts: string[] = [];
    let count = 0;
    let lastAtomic = true;
    let leadingSign = false;
    while (this.pos < this.tokens.length) {
      const t = this.peek()!;
      if (t.kind === 'close') {
        if (context.stopAtClose) {
          this.pos++;
          break;
        }
        this.pos++;
        continue;
      }
      const item = this.parsePostfix(context, parts);
      if (item === null) continue;
      if (item.text.length === 0) continue;
      if (count === 0 && (item.text === 'minus' || item.text === 'plus')) leadingSign = true;
      parts.push(item.text);
      lastAtomic = item.atomic;
      count++;
    }
    const atomic = count === 1 ? lastAtomic : count === 2 && leadingSign && lastAtomic;
    return { text: join(parts), atomic };
  }

  /** A required argument: `{...}` group or a single following token. */
  private parseArgument(context: { inLimit?: boolean } = {}): Spoken {
    const t = this.peek();
    if (!t) return { text: '', atomic: true };
    if (t.kind === 'open') {
      this.pos++;
      return this.parseSequence({ ...context, stopAtClose: true });
    }
    const item = this.parseAtom(context, []);
    return item ?? { text: '', atomic: true };
  }

  /** Raw text of a `{...}` argument (for \text and \mathbb). */
  private rawArgument(): string {
    const t = this.peek();
    if (!t) return '';
    if (t.kind === 'raw') {
      this.pos++;
      return t.value.replace(/[{}]/g, '').replace(/\\/g, '');
    }
    if (t.kind !== 'open') {
      this.pos++;
      return tokenText(t);
    }
    this.pos++;
    let depth = 1;
    let out = '';
    while (this.pos < this.tokens.length) {
      const tok = this.next()!;
      if (tok.kind === 'open') depth++;
      if (tok.kind === 'close') {
        depth--;
        if (depth === 0) break;
      }
      out += tokenText(tok);
    }
    return out;
  }

  private parsePostfix(context: { inLimit?: boolean }, preceding: string[]): Spoken | null {
    const atom = this.parseAtom(context, preceding);
    if (atom === null) return null;
    let text = atom.text;
    let atomic = atom.atomic;
    for (;;) {
      const t = this.peek();
      if (t?.kind === 'sup') {
        this.pos++;
        text = this.readExponent(text);
        atomic = false;
      } else if (t?.kind === 'sub') {
        this.pos++;
        const sub = this.parseArgument(context);
        text = sub.atomic ? `${text} z indeksem ${sub.text}` : `${text} z indeksem ${sub.text}, koniec indeksu,`;
        atomic = false;
      } else {
        break;
      }
    }
    return { text, atomic };
  }

  private readExponent(base: string): string {
    const t = this.peek();
    const isCirc =
      (t?.kind === 'cmd' && t.value === 'circ') ||
      (t?.kind === 'open' && this.tokens[this.pos + 1]?.kind === 'cmd' &&
        (this.tokens[this.pos + 1] as { value: string }).value === 'circ' &&
        this.tokens[this.pos + 2]?.kind === 'close');
    if (isCirc) {
      this.pos += t?.kind === 'open' ? 3 : 1;
      return `${base} ${degreesWord(base)}`;
    }
    const exp = this.parseArgument();
    if (exp.text === '2') return `${base} do kwadratu`;
    if (exp.text === '3') return `${base} do sześcianu`;
    if (exp.atomic) return `${base} do potęgi ${exp.text}`;
    return `${base} do potęgi ${exp.text}, koniec wykładnika,`;
  }

  private parseAtom(context: { inLimit?: boolean }, preceding: string[]): Spoken | null {
    const t = this.next();
    if (!t) return null;
    switch (t.kind) {
      case 'num':
        return { text: t.value, atomic: true };
      case 'letter':
        return { text: t.value, atomic: true };
      case 'open':
        return this.parseSequence({ ...context, stopAtClose: true });
      case 'close':
        return { text: '', atomic: true };
      case 'raw':
        return { text: t.value, atomic: true };
      case 'sup':
      case 'sub':
        // Dangling script with no base: read the argument and move on.
        return this.parseArgument(context);
      case 'op':
        return this.parseOperator(t.value, preceding);
      case 'cmd':
        return this.parseCommand(t.value, context);
    }
  }

  private parseOperator(op: string, preceding: string[]): Spoken {
    switch (op) {
      case '+':
        return { text: 'plus', atomic: false };
      case '-':
        return { text: 'minus', atomic: false };
      case '=':
        return { text: 'równa się', atomic: false };
      case '<':
        return { text: 'jest mniejsze od', atomic: false };
      case '>':
        return { text: 'jest większe od', atomic: false };
      case '/':
        return { text: 'przez', atomic: false };
      case '*':
        return { text: 'razy', atomic: false };
      case ',':
        return { text: ',', atomic: false };
      case ';':
        return { text: ',', atomic: false };
      case '!':
        return { text: 'silnia', atomic: false };
      case "'":
        return { text: 'prim', atomic: false };
      case '%':
        return { text: 'procent', atomic: false };
      case '|':
        this.absOpen = !this.absOpen;
        return this.absOpen
          ? { text: 'wartość bezwzględna z', atomic: false }
          : { text: ', koniec wartości bezwzględnej', atomic: false };
      case '(':
      case '[': {
        const prev = preceding[preceding.length - 1];
        const close = op === '(' ? ')' : ']';
        if (prev && /^[a-zA-Z]$/.test(prev)) {
          const inner = this.tryReadSimpleParen(close);
          if (inner !== null) return { text: `od ${inner}`, atomic: false };
        }
        return { text: 'otwórz nawias', atomic: false };
      }
      case ')':
      case ']':
        return { text: 'zamknij nawias', atomic: false };
      default:
        return { text: op, atomic: false };
    }
  }

  /** f(x): if the parenthesis holds one atom, consume it and return its text. */
  private tryReadSimpleParen(close: string): string | null {
    const a = this.tokens[this.pos];
    const b = this.tokens[this.pos + 1];
    if (!a || !b) return null;
    const atomText = a.kind === 'num' || a.kind === 'letter' ? a.value : a.kind === 'cmd' && GREEK[a.value] ? GREEK[a.value]! : null;
    if (atomText === null) return null;
    if (b.kind === 'op' && b.value === close) {
      this.pos += 2;
      return atomText;
    }
    return null;
  }

  private parseCommand(name: string, context: { inLimit?: boolean }): Spoken | null {
    if (SILENT.has(name)) return { text: '', atomic: true };
    if (name === '\\') return { text: ',', atomic: false };
    if (name === '{') return { text: 'zbiór', atomic: false };
    if (name === '}') return { text: ', koniec zbioru', atomic: false };
    if (name === '|') return { text: 'norma', atomic: false };
    if (GREEK[name]) return { text: GREEK[name]!, atomic: true };

    if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
      const num = this.parseArgument(context);
      const den = this.parseArgument(context);
      if (num.atomic && den.atomic) return { text: `${num.text} przez ${den.text}`, atomic: false };
      return {
        text: `ułamek, w liczniku ${num.text}, w mianowniku ${den.text}, koniec ułamka,`,
        atomic: false,
      };
    }

    if (name === 'sqrt') {
      let degree: string | null = null;
      const t = this.peek();
      if (t?.kind === 'op' && t.value === '[') {
        this.pos++;
        const parts: string[] = [];
        while (this.pos < this.tokens.length) {
          const tok = this.next()!;
          if (tok.kind === 'op' && tok.value === ']') break;
          parts.push(tokenText(tok));
        }
        degree = parts.join('').trim();
      }
      const radicand = this.parseArgument(context);
      let head = 'pierwiastek';
      if (degree && degree !== '2') {
        const ordinal = ORDINAL_GENITIVE[degree] ?? `${degree}-tego`;
        head = `pierwiastek ${ordinal} stopnia`;
      }
      const body = `${head} z ${radicand.text}`;
      return { text: radicand.atomic ? body : `${body}, koniec pierwiastka,`, atomic: false };
    }

    if (name === 'mathbb') {
      const letter = this.rawArgument().trim();
      return { text: NUMBER_SETS[letter] ?? `zbioru ${letter}`, atomic: true };
    }

    if (TEXT_COMMANDS.has(name)) {
      return { text: this.rawArgument().trim(), atomic: true };
    }

    if (name === 'mathbf' || name === 'mathit' || name === 'boldsymbol' || name === 'mathcal') {
      return this.parseArgument(context);
    }

    if (name === 'vec' || name === 'overrightarrow') {
      const arg = this.parseArgument(context);
      return { text: `wektor ${arg.text}`, atomic: false };
    }
    if (name === 'overline') {
      const arg = this.parseArgument(context);
      return { text: `odcinek ${arg.text}`, atomic: false };
    }
    if (name === 'binom') {
      const n = this.parseArgument(context);
      const k = this.parseArgument(context);
      return { text: `symbol Newtona ${n.text} po ${k.text}`, atomic: false };
    }

    if (name === 'log' || name === 'ln' || name === 'lg') {
      let head = name === 'ln' ? 'logarytm naturalny' : 'logarytm dziesiętny';
      if (name === 'log' && this.peek()?.kind === 'sub') {
        this.pos++;
        const base = this.parseArgument(context);
        head = `logarytm przy podstawie ${base.text}`;
      }
      const arg = this.parseArgument(context);
      return { text: `${head} z ${arg.text}`, atomic: false };
    }

    if (name === 'lim') {
      if (this.peek()?.kind === 'sub') {
        this.pos++;
        const sub = this.parseArgument({ inLimit: true });
        return { text: `granica przy ${sub.text},`, atomic: false };
      }
      return { text: 'granica', atomic: false };
    }

    if (name === 'sum' || name === 'prod' || name === 'int') {
      const word = name === 'sum' ? 'suma' : name === 'prod' ? 'iloczyn' : 'całka';
      let from = '';
      let to = '';
      for (let k = 0; k < 2; k++) {
        const t = this.peek();
        if (t?.kind === 'sub') {
          this.pos++;
          from = this.parseArgument(context).text;
        } else if (t?.kind === 'sup') {
          this.pos++;
          to = this.parseArgument(context).text;
        }
      }
      const range = join([from ? `od ${from}` : '', to ? `do ${to}` : '']);
      return { text: join([word, range]) + (range ? ',' : ''), atomic: false };
    }

    if (FUNCTIONS[name]) {
      let head = FUNCTIONS[name]!;
      if (this.peek()?.kind === 'sup') {
        this.pos++;
        const exp = this.parseArgument(context);
        head = exp.text === '2' ? `${head} kwadrat` : `${head} do potęgi ${exp.text}`;
      }
      const arg = this.parseArgument(context);
      return { text: join([head, arg.text]), atomic: false };
    }

    if (name === 'to' && context.inLimit) return { text: 'dążącym do', atomic: false };
    if (name === 'infty' && context.inLimit) return { text: 'nieskończoności', atomic: true };
    if (SYMBOLS[name]) return { text: SYMBOLS[name]!, atomic: name === 'infty' || name === 'emptyset' };

    // Unknown command: drop the backslash, keep the name.
    return { text: name, atomic: true };
  }
}

function tokenText(t: Token): string {
  switch (t.kind) {
    case 'cmd':
      return t.value === ' ' || t.value === ',' ? ' ' : '';
    case 'num':
    case 'letter':
    case 'op':
    case 'raw':
      return t.value;
    case 'open':
    case 'close':
    case 'sup':
    case 'sub':
      return '';
  }
}

/** Convert a LaTeX math expression (no `$` delimiters) into spoken Polish. */
export function latexToPolishSpeech(tex: string): string {
  try {
    const parser = new Parser(tokenize(tex));
    return parser.parseSequence().text.replace(/,$/, '').trim();
  } catch {
    return tex.replace(/\\/g, ' ').replace(/[{}^_]/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

/**
 * Replace every `$$...$$` and `$...$` span inside prose with its spoken
 * form. Text without `$` is returned unchanged.
 */
export function stemToPolishSpeech(text: string): string {
  if (!text.includes('$')) return text;
  return text
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) => latexToPolishSpeech(tex))
    .replace(/\$([^$]+?)\$/g, (_, tex: string) => latexToPolishSpeech(tex))
    // "w zbiorze $\mathbb{R}$" would read "w zbiorze zbioru liczb ...".
    .replace(/\b(zbiorze|zbiór|zbioru) zbioru liczb/g, '$1 liczb');
}
