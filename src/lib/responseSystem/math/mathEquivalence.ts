/**
 * Structured Mathematical Expression Parser, Canonicalizer, LaTeX Converter & Equivalence Engine.
 *
 * Architectural guarantee for `math_editor` and `EvaluationEngine`:
 * - `math_editor` NEVER emits raw visual text alone; it produces a structured AST (`MathAstNode`),
 *   a canonical algebraic string, display LaTeX, and explicit parse errors.
 * - `EvaluationEngine` NEVER compares math expressions via naive string equality; it verifies
 *   mathematical equivalence across equivalent algebraic/numeric/inequality forms without `eval()`.
 */

import type { MathAstNode, MathEditorFieldValue } from '../contracts/response-contract.schema.js';

type TokenType =
  | 'number'
  | 'ident'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'rel'
  | 'sep'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
}

const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function normalizeMathText(input: string): string {
  let s = (input || '').trim();
  // Convert Arabic-Indic digits to ASCII digits
  s = s.replace(/[٠-٩]/g, (ch) => ARABIC_DIGITS[ch] ?? ch);
  // Normalize common math unicode & LaTeX shorthands
  s = s
    .replace(/\\dfrac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, 'sqrt($1)')
    .replace(/\\times|\\cdot|×|·/g, '*')
    .replace(/\\div|÷/g, '/')
    .replace(/−|–|—/g, '-')
    .replace(/\\le|\\leq|≤/g, '<=')
    .replace(/\\ge|\\geq|≥/g, '>=')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√\s*\(([^()]+)\)/g, 'sqrt($1)')
    .replace(/√\s*([0-9]+(?:\.[0-9]+)?|[a-zA-Z])/g, 'sqrt($1)')
    .replace(/\[/g, '(')
    .replace(/\]/g, ')')
    .replace(/\$/g, '')
    .replace(/،/g, ',');

  // Decimal comma between digits -> dot (e.g., 2,5 -> 2.5), while keeping ; as tuple separator
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  return s.replace(/\s+/g, ' ').trim();
}

export function parseNumericValue(raw: string): number | null {
  const cleaned = normalizeMathText(raw);
  if (!cleaned) return null;

  // Allow plain number (optional sign, optional decimal)
  if (/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }

  // Allow simple fraction a/b
  const fracMatch = cleaned.match(/^\(?\s*([+-]?\d+(?:\.\d+)?)\s*\)?\s*\/\s*\(?\s*([+-]?\d+(?:\.\d+)?)\s*\)?$/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || Math.abs(den) < 1e-12) {
      return null;
    }
    return num / den;
  }

  // Allow percentage like 80%
  const pctMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\s*%$/);
  if (pctMatch) {
    const val = Number(pctMatch[1]);
    return Number.isFinite(val) ? val / 100 : null;
  }

  return null;
}

function tokenize(raw: string): { tokens: Token[]; error: string | null } {
  const s = normalizeMathText(raw);
  const tokens: Token[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if (ch === ' ' || ch === '\t' || ch === '\n') {
      i += 1;
      continue;
    }

    // Two-character relational operators
    const two = s.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '!=') {
      tokens.push({ type: 'rel', value: two });
      i += 2;
      continue;
    }

    if (ch === '=' || ch === '<' || ch === '>') {
      tokens.push({ type: 'rel', value: ch });
      i += 1;
      continue;
    }

    if (ch === ';') {
      tokens.push({ type: 'sep', value: ';' });
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')' });
      i += 1;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    // Number literal
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(s[i + 1] ?? ''))) {
      let start = i;
      let dots = 0;
      while (i < s.length && (/\d/.test(s[i]) || s[i] === '.')) {
        if (s[i] === '.') dots += 1;
        i += 1;
      }
      if (dots > 1) {
        return { tokens: [], error: 'عدد عشري غير صالح (أكثر من فاصلة).' };
      }
      tokens.push({ type: 'number', value: s.slice(start, i) });
      continue;
    }

    // Identifier (sqrt, sin, cos, tan, abs, pi, or single-letter variable like x, y)
    if (/[a-zA-Z]/.test(ch)) {
      let start = i;
      while (i < s.length && /[a-zA-Z]/.test(s[i])) {
        i += 1;
      }
      const word = s.slice(start, i);
      const lower = word.toLowerCase();
      if (lower === 'sqrt' || lower === 'abs' || lower === 'sin' || lower === 'cos' || lower === 'tan' || lower === 'pi') {
        tokens.push({ type: 'ident', value: lower });
      } else {
        // Split implicit multi-letter variable sequences like xy into x * y
        for (let k = 0; k < word.length; k += 1) {
          tokens.push({ type: 'ident', value: word[k] });
        }
      }
      continue;
    }

    return { tokens: [], error: `رمز غير معروف في التعبير الرياضي: "${ch}"` };
  }

  // Insert implicit multiplication tokens (e.g. 3x -> 3*x, 5sqrt(5) -> 5*sqrt(5), (x+1)(x-1) -> (x+1)*(x-1), 2(x+3) -> 2*(x+3))
  const withImplicitMul: Token[] = [];
  const isFuncName = (v: string) =>
    v === 'sqrt' || v === 'abs' || v === 'sin' || v === 'cos' || v === 'tan';

  for (let idx = 0; idx < tokens.length; idx += 1) {
    const cur = tokens[idx];
    const prev = withImplicitMul[withImplicitMul.length - 1];
    if (prev) {
      const prevEndsFactor =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !isFuncName(prev.value));
      const curStartsFactor =
        cur.type === 'ident' || cur.type === 'lparen' || cur.type === 'number';
      if (prevEndsFactor && curStartsFactor) {
        // Avoid inserting * between function name and '(' (already excluded above)
        withImplicitMul.push({ type: 'op', value: '*' });
      }
    }
    withImplicitMul.push(cur);
  }

  withImplicitMul.push({ type: 'eof', value: '' });
  return { tokens: withImplicitMul, error: null };
}

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.pos] ?? { type: 'eof', value: '' };
  }

  private consume(): Token {
    const tok = this.peek();
    this.pos += 1;
    return tok;
  }

  parseRoot(): MathAstNode {
    const first = this.parseRelation();
    if (this.peek().type === 'sep') {
      const items: MathAstNode[] = [first];
      while (this.peek().type === 'sep') {
        this.consume();
        items.push(this.parseRelation());
      }
      if (this.peek().type !== 'eof') {
        throw new Error('بقايا غير متوقعة في نهاية التعبير.');
      }
      return { type: 'tuple', items };
    }
    if (this.peek().type !== 'eof') {
      throw new Error(`رمز غير متوقع: "${this.peek().value}"`);
    }
    return first;
  }

  private parseRelation(): MathAstNode {
    const left = this.parseAddSub();
    if (this.peek().type === 'rel') {
      const op = this.consume().value;
      const right = this.parseAddSub();
      return { type: 'relation', op, left, right };
    }
    return left;
  }

  private parseAddSub(): MathAstNode {
    let node = this.parseMulDiv();
    while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMulDiv();
      node = { type: 'binary_op', op, left: node, right };
    }
    return node;
  }

  private parseMulDiv(): MathAstNode {
    let node = this.parseUnary();
    while (this.peek().type === 'op' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.consume().value;
      const right = this.parseUnary();
      node = { type: 'binary_op', op, left: node, right };
    }
    return node;
  }

  private parseUnary(): MathAstNode {
    if (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const arg = this.parseUnary();
      if (op === '+') return arg;
      return { type: 'unary_op', op: '-', arg };
    }
    return this.parsePower();
  }

  private parsePower(): MathAstNode {
    let base = this.parsePrimary();
    if (this.peek().type === 'op' && this.peek().value === '^') {
      this.consume();
      const exp = this.parseUnary();
      base = { type: 'binary_op', op: '^', left: base, right: exp };
    }
    return base;
  }

  private parsePrimary(): MathAstNode {
    const tok = this.peek();

    if (tok.type === 'number') {
      this.consume();
      return { type: 'number', value: Number(tok.value) };
    }

    if (tok.type === 'ident') {
      this.consume();
      if (
        tok.value === 'sqrt' ||
        tok.value === 'abs' ||
        tok.value === 'sin' ||
        tok.value === 'cos' ||
        tok.value === 'tan' ||
        tok.value === 'ln' ||
        tok.value === 'exp' ||
        tok.value === 'log'
      ) {
        if (this.peek().type !== 'lparen') {
          throw new Error(`يجب وضع قوسين بعد الدالة ${tok.value}(...)`);
        }
        this.consume();
        const arg = this.parseAddSub();
        if (this.peek().type !== 'rparen') {
          throw new Error(`قوس مغلق ناقص بعد ${tok.value}(...)`);
        }
        this.consume();
        return { type: 'func', name: tok.value, arg };
      }
      if (tok.value === 'pi') {
        return { type: 'number', value: Math.PI };
      }
      return { type: 'variable', value: tok.value };
    }

    if (tok.type === 'lparen') {
      this.consume();
      const first = this.parseRelation();
      if (this.peek().type === 'sep') {
        const items: MathAstNode[] = [first];
        while (this.peek().type === 'sep') {
          this.consume();
          items.push(this.parseRelation());
        }
        if (this.peek().type !== 'rparen') {
          throw new Error('قوس مغلق ناقص في الثنائية.');
        }
        this.consume();
        return { type: 'tuple', items };
      }
      if (this.peek().type !== 'rparen') {
        throw new Error('قوس مغلق ناقص.');
      }
      this.consume();
      return first;
    }

    throw new Error('تعبير رياضي غير مكتمل.');
  }
}

export function collectVariables(node: MathAstNode | null, out = new Set<string>()): string[] {
  if (!node) return Array.from(out);
  if (node.type === 'variable' && typeof node.value === 'string') {
    out.add(node.value);
  }
  if (node.left) collectVariables(node.left, out);
  if (node.right) collectVariables(node.right, out);
  if (node.arg) collectVariables(node.arg, out);
  if (node.items) {
    for (const item of node.items) collectVariables(item, out);
  }
  return Array.from(out).sort();
}

export function astToCanonical(node: MathAstNode): string {
  switch (node.type) {
    case 'number':
      return String(node.value);
    case 'variable':
      return String(node.value);
    case 'unary_op':
      return `(-${astToCanonical(node.arg!)})`;
    case 'func':
      return `${node.name}(${astToCanonical(node.arg!)})`;
    case 'binary_op':
      return `(${astToCanonical(node.left!)}${node.op}${astToCanonical(node.right!)})`;
    case 'relation':
      return `${astToCanonical(node.left!)} ${node.op} ${astToCanonical(node.right!)}`;
    case 'tuple':
      return `(${(node.items ?? []).map(astToCanonical).join(' ; ')})`;
  }
}

export function astToLatex(node: MathAstNode, parentPrec = 0): string {
  const precOf = (op?: string): number => {
    if (op === '+' || op === '-') return 1;
    if (op === '*' || op === '/') return 2;
    if (op === '^') return 3;
    return 0;
  };

  switch (node.type) {
    case 'number':
      return String(node.value);
    case 'variable':
      return String(node.value);
    case 'unary_op':
      return `-${astToLatex(node.arg!, 2)}`;
    case 'func':
      if (node.name === 'sqrt') return `\\sqrt{${astToLatex(node.arg!, 0)}}`;
      if (node.name === 'abs') return `\\left|${astToLatex(node.arg!, 0)}\\right|`;
      return `\\${node.name}\\left(${astToLatex(node.arg!, 0)}\\right)`;
    case 'tuple':
      return `\\left(${(node.items ?? []).map((x) => astToLatex(x, 0)).join(' ; ')}\\right)`;
    case 'relation': {
      const sym =
        node.op === '<='
          ? '\\le'
          : node.op === '>='
            ? '\\ge'
            : node.op === '!='
              ? '\\neq'
              : node.op ?? '=';
      return `${astToLatex(node.left!, 0)} ${sym} ${astToLatex(node.right!, 0)}`;
    }
    case 'binary_op': {
      const p = precOf(node.op);
      if (node.op === '/') {
        return `\\dfrac{${astToLatex(node.left!, 0)}}{${astToLatex(node.right!, 0)}}`;
      }
      if (node.op === '^') {
        const base =
          node.left!.type === 'binary_op' || node.left!.type === 'unary_op'
            ? `\\left(${astToLatex(node.left!, 0)}\\right)`
            : astToLatex(node.left!, 3);
        return `${base}^{${astToLatex(node.right!, 0)}}`;
      }
      const leftStr = astToLatex(node.left!, p);
      const rightStr = astToLatex(node.right!, node.op === '-' ? p + 1 : p);
      let combined: string;
      if (node.op === '*') {
        const omitDot =
          node.left!.type === 'number' &&
          (node.right!.type === 'variable' ||
            node.right!.type === 'func' ||
            node.right!.type === 'binary_op');
        combined = omitDot ? `${leftStr}${rightStr}` : `${leftStr} \\times ${rightStr}`;
      } else {
        combined = `${leftStr} ${node.op} ${rightStr}`;
      }
      return p < parentPrec ? `\\left(${combined}\\right)` : combined;
    }
  }
}

export function buildMathEditorValue(rawInput: string): MathEditorFieldValue {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return {
      kind: 'structured_math_expression',
      raw_input: '',
      display_latex: '',
      canonical_expr: '',
      ast: null,
      variables_used: [],
      parse_error: null,
    };
  }

  const { tokens, error } = tokenize(trimmed);
  if (error) {
    return {
      kind: 'structured_math_expression',
      raw_input: trimmed,
      display_latex: trimmed,
      canonical_expr: '',
      ast: null,
      variables_used: [],
      parse_error: error,
    };
  }

  try {
    const parser = new Parser(tokens);
    const ast = parser.parseRoot();
    const vars = collectVariables(ast);
    return {
      kind: 'structured_math_expression',
      raw_input: trimmed,
      display_latex: astToLatex(ast),
      canonical_expr: astToCanonical(ast),
      ast,
      variables_used: vars,
      parse_error: null,
    };
  } catch (err) {
    return {
      kind: 'structured_math_expression',
      raw_input: trimmed,
      display_latex: trimmed,
      canonical_expr: '',
      ast: null,
      variables_used: [],
      parse_error: err instanceof Error ? err.message : 'صيغة رياضية غير صالحة.',
    };
  }
}

export function evaluateAst(node: MathAstNode, env: Record<string, number>): number {
  switch (node.type) {
    case 'number':
      return Number(node.value);
    case 'variable': {
      const k = String(node.value);
      if (k === 'pi') return Math.PI;
      if (k === 'e') return Math.E;
      if (!(k in env)) return NaN;
      return env[k];
    }
    case 'unary_op':
      return -evaluateAst(node.arg!, env);
    case 'func': {
      const v = evaluateAst(node.arg!, env);
      if (!Number.isFinite(v)) return NaN;
      switch (node.name) {
        case 'sqrt':
          return v < 0 ? NaN : Math.sqrt(v);
        case 'abs':
          return Math.abs(v);
        case 'sin':
          return Math.sin(v);
        case 'cos':
          return Math.cos(v);
        case 'tan':
          return Math.tan(v);
        case 'ln':
          return v <= 0 ? NaN : Math.log(v);
        case 'exp':
          return Math.exp(v);
        case 'log':
          return v <= 0 ? NaN : Math.log10(v);
        default:
          return NaN;
      }
    }
    case 'binary_op': {
      const l = evaluateAst(node.left!, env);
      const r = evaluateAst(node.right!, env);
      if (!Number.isFinite(l) || !Number.isFinite(r)) return NaN;
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          return Math.abs(r) < 1e-12 ? NaN : l / r;
        case '^':
          return Math.pow(l, r);
        default:
          return NaN;
      }
    }
    default:
      return NaN;
  }
}

function evaluateRelationTruth(node: MathAstNode, env: Record<string, number>): boolean | null {
  if (node.type !== 'relation' || !node.left || !node.right) return null;
  const l = evaluateAst(node.left, env);
  const r = evaluateAst(node.right, env);
  if (!Number.isFinite(l) || !Number.isFinite(r)) return null;
  const eps = 1e-7;
  switch (node.op) {
    case '=':
      return Math.abs(l - r) <= eps;
    case '<=':
      return l <= r + eps;
    case '>=':
      return l >= r - eps;
    case '<':
      return l < r - eps;
    case '>':
      return l > r + eps;
    case '!=':
      return Math.abs(l - r) > eps;
    default:
      return null;
  }
}

// Deterministic sample grid for symbolic equivalence checks (avoids zero/trivial coincidences)
const SAMPLE_POINTS = [-4.3, -3.0, -2.17, -1.25, -0.4, 0.35, 1.5, 2.71, 3.6, 5.13, 7.2];

export function areMathExpressionsEquivalent(
  studentExprOrAst: string | MathAstNode,
  expectedExpr: string,
  tolerance = 1e-5
): { equivalent: boolean; method: string } {
  const sAst =
    typeof studentExprOrAst === 'string'
      ? buildMathEditorValue(studentExprOrAst).ast
      : studentExprOrAst;
  const eParsed = buildMathEditorValue(expectedExpr);
  const eAst = eParsed.ast;

  if (!sAst || !eAst) {
    return { equivalent: false, method: 'unparseable' };
  }

  // Case 1: Ordered tuples (e.g. (15 ; 10))
  if (sAst.type === 'tuple' || eAst.type === 'tuple') {
    if (sAst.type !== 'tuple' || eAst.type !== 'tuple') {
      return { equivalent: false, method: 'tuple_mismatch' };
    }
    const sItems = sAst.items ?? [];
    const eItems = eAst.items ?? [];
    if (sItems.length !== eItems.length) {
      return { equivalent: false, method: 'tuple_length_mismatch' };
    }
    for (let i = 0; i < sItems.length; i += 1) {
      const sub = areMathExpressionsEquivalent(sItems[i], astToCanonical(eItems[i]), tolerance);
      if (!sub.equivalent) return { equivalent: false, method: 'tuple_element_mismatch' };
    }
    return { equivalent: true, method: 'tuple_numeric_equivalence' };
  }

  // Case 2: Relations (equations / inequalities like x >= -3 vs -3 <= x)
  if (sAst.type === 'relation' || eAst.type === 'relation') {
    if (sAst.type !== 'relation' || eAst.type !== 'relation') {
      return { equivalent: false, method: 'relation_mismatch' };
    }
    const vars = Array.from(new Set([...collectVariables(sAst), ...collectVariables(eAst)]));
    if (vars.length === 0) {
      const sVal = evaluateRelationTruth(sAst, {});
      const eVal = evaluateRelationTruth(eAst, {});
      return { equivalent: sVal !== null && sVal === eVal, method: 'constant_relation' };
    }
    if (vars.length === 1) {
      const v = vars[0];
      // Dense probe around boundary values including integers -10..10 and fractional offsets
      const testVals: number[] = [];
      for (let k = -10; k <= 10; k += 1) {
        testVals.push(k - 0.01, k, k + 0.01);
      }
      for (const x of testVals) {
        const sRes = evaluateRelationTruth(sAst, { [v]: x });
        const eRes = evaluateRelationTruth(eAst, { [v]: x });
        if (sRes === null || eRes === null || sRes !== eRes) {
          return { equivalent: false, method: 'inequality_truth_set_mismatch' };
        }
      }
      return { equivalent: true, method: 'inequality_truth_set_equivalence' };
    }
    return { equivalent: false, method: 'multivar_relation_unsupported' };
  }

  // Case 3: Pure constant expressions (e.g. 5*sqrt(5) vs sqrt(125), 22/21 vs 44/42)
  const sVars = collectVariables(sAst);
  const eVars = collectVariables(eAst);
  const allVars = Array.from(new Set([...sVars, ...eVars]));

  if (allVars.length === 0) {
    const sv = evaluateAst(sAst, {});
    const ev = evaluateAst(eAst, {});
    if (!Number.isFinite(sv) || !Number.isFinite(ev)) {
      return { equivalent: false, method: 'numeric_nan' };
    }
    return {
      equivalent: Math.abs(sv - ev) <= tolerance * Math.max(1, Math.abs(ev)),
      method: 'constant_numeric_equivalence',
    };
  }

  // Case 4: Algebraic expressions with variables (e.g. 3x^2 - 12x + 10 ≡ 10 - 12x + 3x^2)
  if (allVars.length === 1) {
    const v = allVars[0];
    let validSamples = 0;
    for (const x of SAMPLE_POINTS) {
      const sv = evaluateAst(sAst, { [v]: x });
      const ev = evaluateAst(eAst, { [v]: x });
      if (!Number.isFinite(sv) || !Number.isFinite(ev)) continue;
      validSamples += 1;
      if (Math.abs(sv - ev) > tolerance * Math.max(1, Math.abs(ev))) {
        return { equivalent: false, method: 'algebraic_sample_mismatch' };
      }
    }
    return {
      equivalent: validSamples >= 5,
      method: 'algebraic_multipoint_equivalence',
    };
  }

  // 2+ variables: deterministic paired grid
  let validSamples = 0;
  for (let i = 0; i < 9; i += 1) {
    const env: Record<string, number> = {};
    allVars.forEach((v, idx) => {
      env[v] = SAMPLE_POINTS[(i + idx * 3) % SAMPLE_POINTS.length];
    });
    const sv = evaluateAst(sAst, env);
    const ev = evaluateAst(eAst, env);
    if (!Number.isFinite(sv) || !Number.isFinite(ev)) continue;
    validSamples += 1;
    if (Math.abs(sv - ev) > tolerance * Math.max(1, Math.abs(ev))) {
      return { equivalent: false, method: 'multivar_sample_mismatch' };
    }
  }
  return {
    equivalent: validSamples >= 5,
    method: 'multivar_multipoint_equivalence',
  };
}

/**
 * Checks syntactic form constraints required by certain math questions
 * (e.g., factored product `(3x-6)(3x+2)` rather than expanded `9x^2-12x-12`,
 * or simplified radical `5*sqrt(5)` rather than unsimplified `3*sqrt(20)-sqrt(45)+2*sqrt(5)`).
 */
export function checkRequiredMathForm(
  ast: MathAstNode | null,
  requiredForm?: 'any_equivalent' | 'factored_product' | 'a_sqrt_b' | 'irreducible_fraction' | 'pair_ordered'
): { ok: boolean; reason_ar?: string } {
  if (!requiredForm || requiredForm === 'any_equivalent') return { ok: true };
  if (!ast) return { ok: false, reason_ar: 'التعبير الرياضي غير مكتمل.' };

  if (requiredForm === 'factored_product') {
    // Top-level must be a multiplication whose factors contain at least 2 non-constant linear factors (or power of factor)
    const isProduct =
      (ast.type === 'binary_op' && ast.op === '*') ||
      (ast.type === 'binary_op' && ast.op === '^');
    if (!isProduct) {
      return {
        ok: false,
        reason_ar: 'المطلوب تحليل العبارة إلى جداء عاملين وليس نشرها.',
      };
    }
    return { ok: true };
  }

  if (requiredForm === 'a_sqrt_b') {
    // Must be `a*sqrt(b)` or `sqrt(b)` or `-a*sqrt(b)` (no top-level + or -)
    const core = ast.type === 'unary_op' && ast.op === '-' ? ast.arg! : ast;
    const isSimpleRadical =
      (core.type === 'func' && core.name === 'sqrt') ||
      (core.type === 'binary_op' &&
        core.op === '*' &&
        ((core.left?.type === 'number' && core.right?.type === 'func' && core.right.name === 'sqrt') ||
          (core.right?.type === 'number' && core.left?.type === 'func' && core.left.name === 'sqrt')));
    if (!isSimpleRadical) {
      return {
        ok: false,
        reason_ar: 'يجب تبسيط العبارة إلى الشكل النهائي a√b وليس تركها مجموع حدود.',
      };
    }
    return { ok: true };
  }

  if (requiredForm === 'irreducible_fraction') {
    if (ast.type !== 'binary_op' || ast.op !== '/' || ast.left?.type !== 'number' || ast.right?.type !== 'number') {
      return { ok: false, reason_ar: 'اكتب الإجابة على شكل كسر a/b غير قابل للاختزال.' };
    }
    const a = Math.round(Math.abs(Number(ast.left.value)));
    const b = Math.round(Math.abs(Number(ast.right.value)));
    if (!Number.isInteger(Number(ast.left.value)) || !Number.isInteger(Number(ast.right.value)) || b === 0) {
      return { ok: false, reason_ar: 'يجب أن يكون البسط والمقام عددين صحيحين.' };
    }
    const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));
    if (gcd(a, b) !== 1) {
      return { ok: false, reason_ar: 'الكسر قابل للاختزال أكثر (البسط والمقام ليسا أوليين فيما بينهما).' };
    }
    return { ok: true };
  }

  if (requiredForm === 'pair_ordered') {
    if (ast.type !== 'tuple' || (ast.items?.length ?? 0) !== 2) {
      return { ok: false, reason_ar: 'اكتب الحل على شكل ثنائية مرتّبة (x ; y).' };
    }
    return { ok: true };
  }

  return { ok: true };
}
