// SPDX-FileCopyrightText: 2026 LogicLoom Kamil Zwarycz
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'bun:test';

import { latexToPolishSpeech, stemToPolishSpeech } from '../src/latex-to-polish';

const say = latexToPolishSpeech;

describe('latexToPolishSpeech: fractions', () => {
  it('reads a fraction of two atoms as "X przez Y"', () => {
    expect(say('\\frac{1}{2}')).toBe('1 przez 2');
    expect(say('\\dfrac{a}{b}')).toBe('a przez b');
    expect(say('\\tfrac{3}{4}')).toBe('3 przez 4');
  });

  it('reads a compound fraction with explicit numerator, denominator and end marker', () => {
    expect(say('\\frac{x+1}{x-1}')).toBe(
      'ułamek, w liczniku x plus 1, w mianowniku x minus 1, koniec ułamka',
    );
  });

  it('nests fractions', () => {
    expect(say('\\frac{1}{\\frac{1}{2}+1}')).toBe(
      'ułamek, w liczniku 1, w mianowniku 1 przez 2 plus 1, koniec ułamka',
    );
  });
});

describe('latexToPolishSpeech: roots', () => {
  it('reads a square root of an atom without an end marker', () => {
    expect(say('\\sqrt{2}')).toBe('pierwiastek z 2');
  });

  it('closes a square root of a compound radicand', () => {
    expect(say('\\sqrt{x+1}')).toBe('pierwiastek z x plus 1, koniec pierwiastka');
  });

  it('reads root degree as a Polish ordinal in the genitive', () => {
    expect(say('\\sqrt[3]{8}')).toBe('pierwiastek trzeciego stopnia z 8');
    expect(say('\\sqrt[4]{x+y}')).toBe('pierwiastek czwartego stopnia z x plus y, koniec pierwiastka');
    expect(say('\\sqrt[n]{a}')).toBe('pierwiastek n-tego stopnia z a');
  });
});

describe('latexToPolishSpeech: powers', () => {
  it('reads squares and cubes idiomatically', () => {
    expect(say('x^2')).toBe('x do kwadratu');
    expect(say('a^{3}')).toBe('a do sześcianu');
  });

  it('reads other atomic exponents without an end marker', () => {
    expect(say('2^n')).toBe('2 do potęgi n');
    expect(say('2^{-1}')).toBe('2 do potęgi minus 1');
  });

  it('closes a compound exponent', () => {
    expect(say('e^{x+1}')).toBe('e do potęgi x plus 1, koniec wykładnika');
  });

  it('reads degrees with Polish number agreement', () => {
    expect(say('30^\\circ')).toBe('30 stopni');
    expect(say('1^{\\circ}')).toBe('1 stopień');
    expect(say('22^\\circ')).toBe('22 stopnie');
    expect(say('12^\\circ')).toBe('12 stopni');
  });
});

describe('latexToPolishSpeech: subscripts and functions', () => {
  it('reads logarithm bases', () => {
    expect(say('\\log_2 8')).toBe('logarytm przy podstawie 2 z 8');
    expect(say('\\log_{3}{x}')).toBe('logarytm przy podstawie 3 z x');
  });

  it('reads base-less log as the decimal logarithm (Polish school convention)', () => {
    expect(say('\\log 100')).toBe('logarytm dziesiętny z 100');
    expect(say('\\ln x')).toBe('logarytm naturalny z x');
  });

  it('reads limits', () => {
    expect(say('\\lim_{x \\to 0} x')).toBe('granica przy x dążącym do 0, x');
    expect(say('\\lim_{n \\to \\infty} a_n')).toBe(
      'granica przy n dążącym do nieskończoności, a z indeksem n',
    );
  });

  it('reads plain subscripts as "z indeksem"', () => {
    expect(say('a_1')).toBe('a z indeksem 1');
    expect(say('a_{n+1}')).toBe('a z indeksem n plus 1, koniec indeksu');
  });

  it('reads trigonometric functions in Polish', () => {
    expect(say('\\sin x')).toBe('sinus x');
    expect(say('\\cos\\alpha')).toBe('cosinus alfa');
    expect(say('\\tan x')).toBe('tangens x');
    expect(say('\\tg x')).toBe('tangens x');
    expect(say('\\ctg x')).toBe('cotangens x');
    expect(say('\\sin^2 x')).toBe('sinus kwadrat x');
  });

  it('reads f(x) as "f od x"', () => {
    expect(say('f(x)=2x')).toBe('f od x równa się 2 x');
  });
});

describe('latexToPolishSpeech: sets, relations, symbols', () => {
  it('reads number sets in the genitive', () => {
    expect(say('x \\in \\mathbb{R}')).toBe('x należy do zbioru liczb rzeczywistych');
    expect(say('n \\in \\mathbb{N}')).toBe('n należy do zbioru liczb naturalnych');
    expect(say('k \\in \\mathbb{Z}')).toBe('k należy do zbioru liczb całkowitych');
    expect(say('q \\notin \\mathbb{Q}')).toBe('q nie należy do zbioru liczb wymiernych');
    expect(say('z \\in \\mathbb{C}')).toBe('z należy do zbioru liczb zespolonych');
  });

  it('reads relations', () => {
    expect(say('a \\le b')).toBe('a jest mniejsze lub równe b');
    expect(say('a \\geq b')).toBe('a jest większe lub równe b');
    expect(say('a < b')).toBe('a jest mniejsze od b');
    expect(say('a > b')).toBe('a jest większe od b');
    expect(say('a \\neq b')).toBe('a jest różne od b');
    expect(say('\\pi \\approx 3{,}14')).toBe('pi w przybliżeniu równa się 3,14');
  });

  it('reads Greek letters and operators', () => {
    expect(say('2\\pi r')).toBe('2 pi r');
    expect(say('\\Delta = b^2 - 4ac')).toBe('delta równa się b do kwadratu minus 4 a c');
    expect(say('3 \\cdot 4')).toBe('3 razy 4');
    expect(say('x \\pm 1')).toBe('x plus minus 1');
  });

  it('reads absolute value', () => {
    expect(say('|x-2|')).toBe('wartość bezwzględna z x minus 2, koniec wartości bezwzględnej');
  });
});

describe('latexToPolishSpeech: numbers', () => {
  it('keeps the Polish decimal comma', () => {
    expect(say('2{,}5')).toBe('2,5');
    expect(say('0.75')).toBe('0,75');
  });

  it('reads a leading minus', () => {
    expect(say('-3')).toBe('minus 3');
  });

  it('ignores spacing commands and \\left/\\right', () => {
    expect(say('\\left( x \\right)\\,\;')).toBe('otwórz nawias x zamknij nawias');
  });

  it('reads \\text content verbatim', () => {
    expect(say('5\\text{ cm}')).toBe('5 cm');
  });

  it('never throws on malformed input', () => {
    expect(() => say('\\frac{1')).not.toThrow();
    expect(() => say('}{^_')).not.toThrow();
    expect(() => say('\\unknowncmd{x}')).not.toThrow();
  });
});

describe('stemToPolishSpeech', () => {
  it('replaces inline and display math in prose', () => {
    expect(stemToPolishSpeech('Oblicz $\\frac{1}{2}+x$ dla $x=2$.')).toBe(
      'Oblicz 1 przez 2 plus x dla x równa się 2.',
    );
    expect(stemToPolishSpeech('Wynik: $$\\sqrt{9}$$')).toBe('Wynik: pierwiastek z 9');
  });

  it('leaves prose without math untouched', () => {
    expect(stemToPolishSpeech('Podaj datę bitwy pod Grunwaldem.')).toBe(
      'Podaj datę bitwy pod Grunwaldem.',
    );
  });
});

describe('speech flow details', () => {
  it('pauses after an end marker in the middle of an expression', () => {
    expect(say('a_{n+1} = 2')).toBe('a z indeksem n plus 1, koniec indeksu, równa się 2');
    expect(say('\\frac{x+1}{2} = 3')).toBe(
      'ułamek, w liczniku x plus 1, w mianowniku 2, koniec ułamka, równa się 3',
    );
  });

  it('reads set difference as "minus"', () => {
    expect(say('\\mathbb{R} \\setminus \\{0\\}')).toBe('zbioru liczb rzeczywistych minus zbiór 0, koniec zbioru');
  });

  it('does not double "zbiór" after prose "w zbiorze"', () => {
    expect(stemToPolishSpeech('Rozwiąż w zbiorze $\\mathbb{R}$.')).toBe('Rozwiąż w zbiorze liczb rzeczywistych.');
  });
});
