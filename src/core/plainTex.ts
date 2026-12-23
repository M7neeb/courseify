// A formula typed the way it is said ("U = R * I", "x1,2 = -p/2 ± sqrt(...)") as TeX. Whoever knows
// TeX can type it too: anything with a backslash or a ^{ is taken as it is.

const GREEK: Record<string, string> = { alpha: '\\alpha', beta: '\\beta', gamma: '\\gamma', delta: '\\delta', Delta: '\\Delta', epsilon: '\\varepsilon', eta: '\\eta', theta: '\\vartheta', kappa: '\\kappa', lambda: '\\lambda', mu: '\\mu', pi: '\\pi', rho: '\\rho', sigma: '\\sigma', tau: '\\tau', phi: '\\varphi', omega: '\\omega', Omega: '\\Omega' };
const SIGNS: Record<string, string> = { α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', Δ: 'Delta', η: 'eta', ϑ: 'theta', θ: 'theta', κ: 'kappa', λ: 'lambda', µ: 'mu', μ: 'mu', π: 'pi', ρ: 'rho', σ: 'sigma', τ: 'tau', φ: 'phi', ϕ: 'phi', ω: 'omega' };
const FNS = new Set(['sin', 'cos', 'tan', 'arcsin', 'arccos', 'arctan', 'ln', 'lg', 'log', 'lim', 'min', 'max']);
const UNITS = new Set(['V', 'mV', 'kV', 'A', 'mA', 'kA', 'Ohm', 'kOhm', 'Ω', 'kΩ', 'MΩ', 'W', 'kW', 'mW', 'kWh', 'Wh', 'Hz', 'kHz', 'MHz', 'GHz', 's', 'ms', 'min', 'h', 'm', 'mm', 'cm', 'km', 'kg', 'g', 'N', 'J', 'kJ', 'Pa', 'bar', 'F', 'H', 'C', 'Ah', 'Bit', 'Byte', 'kB', 'MB', 'GB', 'TB', 'KiB', 'MiB', 'GiB', 'l', 'ml', 't', 'K']);
const OPS: Record<string, string> = { '*': '\\cdot ', '·': '\\cdot ', '×': '\\times ', '±': '\\pm ', '−': '-', '–': '-', '≈': '\\approx ', '≤': '\\le ', '≥': '\\ge ', '≠': '\\ne ', '→': '\\to ', '∞': '\\infty ', '%': '\\,\\%', '€': '\\,\\text{€}', '°': '^{\\circ}', '&': '\\&', '#': '\\#', $: '\\$', '~': '\\sim ', '{': '\\{', '}': '\\}', _: '\\_' };

type Token = { k: 'num' | 'id' | 'op'; v: string };

function tokens(text: string): Token[] {
  const out: Token[] = [];
  const re = /(\d+(?:[.,]\d+)*)|((?:Δ|Delta )?[\p{L}][\p{L}]*(?:_\{[^}]*\}|_[\p{L}\p{N}]+|\d+(?:,\d+)*)?)|(<=|>=|!=|->|\+-|\S)/gu;
  for (const m of text.matchAll(re)) out.push(m[1] ? { k: 'num', v: m[1] } : m[2] ? { k: 'id', v: m[2] } : { k: 'op', v: { '<=': '≤', '>=': '≥', '!=': '≠', '->': '→', '+-': '±' }[m[3]!] ?? m[3]! });
  return out;
}

function nameTex(raw: string, afterNumber: boolean): string {
  const v = raw.replace(/^Delta (?=.)/, 'Δ');
  if (v.startsWith('Δ') && v.length > 1) return `\\Delta ${nameTex(v.slice(1), false)}`;
  const plain = SIGNS[v] ?? v;
  if (afterNumber && UNITS.has(v)) return `\\,\\mathrm{${v.replace(/Ohm|Ω/, '\\Omega ')}}`;
  if (v === 'Ω') return '\\Omega ';
  if (GREEK[plain]) return `${GREEK[plain]} `;
  const [, base, sub] = /^(\p{L}+?)(?:_\{([^}]*)\}|_(.+)|(\d+(?:,\d+)*))?$/u.exec(v)?.slice(0, 3) ?? [];
  const low = sub ?? /_(.+)$/.exec(v)?.[1] ?? /(\d+(?:,\d+)*)$/.exec(v)?.[1];
  const head = base ?? v;
  const sign = GREEK[SIGNS[head] ?? head];
  const under = (s: string) => (/^\d/.test(s) || s.length === 1 ? s : `\\mathrm{${s}}`);
  if (sign) return low ? `${sign}_{${under(low)}}` : `${sign} `;
  if (low) return `${head.length > 1 ? `\\mathrm{${head}}` : head}_{${under(low)}}`;
  if (head.length === 1) return head;
  // "Uges" and "Rv" are a letter with something below it; "Leistung" is a word.
  if (/^\p{L}(?:\p{Ll}|ges|ab|zu|max|min|eff|aus|ein|neu|alt|kin|pot|res|nenn)$/u.test(head)) return `${head[0]}_{${under(head.slice(1))}}`;
  return `\\text{${head}}`;
}

export function texFrom(text: string): string {
  if (/\\|\^\{/.test(text)) return text.trim().replace(/^\$+|\$+$/g, '');
  const list = tokens(text);
  let at = 0;

  /** Up to the closing bracket, or the end. */
  function row(close: string): string {
    const parts: string[] = [];
    while (at < list.length) {
      const t = list[at]!;
      if (t.k === 'op' && t.v === close) break;
      if (t.k === 'op' && t.v === '/' && parts.length > 0) {
        at++;
        const over = parts.pop()!;
        parts.push(`\\frac{${bare(over)}}{${bare(part())}}`);
        continue;
      }
      parts.push(part());
    }
    return parts.join(' ');
  }
  const BRACKET = /^\\left\((.*)\\right\)$/s;
  const bare = (tex: string): string => {
    const inner = BRACKET.exec(tex)?.[1];
    return inner !== undefined && !/^[^]*\\right\)[^]*\\left\([^]*$/.test(inner) ? inner : tex;
  };

  function part(): string {
    const t = list[at++];
    if (!t) return '';
    let tex: string;
    if (t.k === 'num') tex = t.v.replace(/,/g, '{,}');
    else if (t.k === 'id') {
      const next = list[at];
      if (/^(sqrt|wurzel|Wurzel)$/.test(t.v)) tex = `\\sqrt{${bare(part())}}`;
      else if (FNS.has(t.v)) tex = `${/^(lg|arc|sin|cos|tan|ln|log|lim|min|max)/.test(t.v) ? `\\${t.v}` : t.v}${next?.v === '(' ? '' : ' '}`;
      else tex = nameTex(t.v, list[at - 2]?.k === 'num');
    } else if (t.v === '√') tex = `\\sqrt{${bare(part())}}`;
    else if (t.v === '(') {
      const inner = row(')');
      at++;
      tex = `\\left(${inner}\\right)`;
    } else if (t.v === '²' || t.v === '³') return `{}^${t.v === '²' ? 2 : 3}`;
    else return OPS[t.v] ?? t.v;
    // What stands above it belongs to it, so that a fraction takes both.
    for (;;) {
      const up = list[at];
      if (up?.k !== 'op') return tex;
      if (up.v === '²' || up.v === '³') (at++, (tex = `${tex}^{${up.v === '²' ? 2 : 3}}`));
      else if (up.v === '^') {
        at++;
        const minus = list[at]?.k === 'op' && /^[-−–]$/.test(list[at]!.v) ? (at++, '-') : '';
        tex = `${tex}^{${minus}${bare(part())}}`;
      } else return tex;
    }
  }

  let out = '';
  while (at < list.length) {
    out += (out ? ' ' : '') + row(')');
    // A bracket nobody opened.
    if (at < list.length) (at++, (out += ' )'));
  }
  return out;
}
