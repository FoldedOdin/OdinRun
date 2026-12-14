export interface ValidationIssue {
  path: string[];
  message: string;
  line?: number;
  column?: number;
}

export class SchemaValidationError extends Error {
  public readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[], summary?: string) {
    const msg =
      summary ??
      issues
        .map((issue) => {
          const pathStr = issue.path.length > 0 ? issue.path.join(".") : "<root>";
          const loc =
            issue.line !== undefined
              ? ` (line ${issue.line}${issue.column !== undefined ? `:${issue.column}` : ""})`
              : "";
          return `${pathStr}${loc}: ${issue.message}`;
        })
        .join("; ");
    super(msg);
    this.name = "SchemaValidationError";
    this.issues = issues;
  }
}

export type ParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: SchemaValidationError };

export interface SchemaType<T> {
  _parse(input: unknown, path: string[]): { ok: true; value: T } | { ok: false; issues: ValidationIssue[] };
  parse(input: unknown): T;
  safeParse(input: unknown): ParseResult<T>;
  optional(): SchemaType<T | undefined>;
  nullable(): SchemaType<T | null>;
  default(defaultValue: T | (() => T)): SchemaType<T>;
  refine(check: (val: T) => boolean, message: string): SchemaType<T>;
}

export abstract class BaseSchema<T> implements SchemaType<T> {
  abstract _parse(
    input: unknown,
    path: string[],
  ): { ok: true; value: T } | { ok: false; issues: ValidationIssue[] };

  parse(input: unknown): T {
    const res = this._parse(input, []);
    if (!res.ok) {
      throw new SchemaValidationError(res.issues);
    }
    return res.value;
  }

  safeParse(input: unknown): ParseResult<T> {
    const res = this._parse(input, []);
    if (!res.ok) {
      return { success: false, error: new SchemaValidationError(res.issues) };
    }
    return { success: true, data: res.value };
  }

  optional(): SchemaType<T | undefined> {
    return new OptionalSchema(this);
  }

  nullable(): SchemaType<T | null> {
    return new NullableSchema(this);
  }

  default(defaultValue: T | (() => T)): SchemaType<T> {
    return new DefaultSchema(this, defaultValue);
  }

  refine(check: (val: T) => boolean, message: string): SchemaType<T> {
    return new RefinedSchema(this, check, message);
  }
}

export class OptionalSchema<T> extends BaseSchema<T | undefined> {
  constructor(private readonly inner: SchemaType<T>) {
    super();
  }
  _parse(input: unknown, path: string[]) {
    if (input === undefined) return { ok: true as const, value: undefined };
    return this.inner._parse(input, path);
  }
}

export class NullableSchema<T> extends BaseSchema<T | null> {
  constructor(private readonly inner: SchemaType<T>) {
    super();
  }
  _parse(input: unknown, path: string[]) {
    if (input === null) return { ok: true as const, value: null };
    return this.inner._parse(input, path);
  }
}

export class DefaultSchema<T> extends BaseSchema<T> {
  constructor(
    private readonly inner: SchemaType<T>,
    private readonly defaultValue: T | (() => T),
  ) {
    super();
  }
  _parse(input: unknown, path: string[]) {
    if (input === undefined || input === null) {
      const val =
        typeof this.defaultValue === "function"
          ? (this.defaultValue as () => T)()
          : this.defaultValue;
      return { ok: true as const, value: val };
    }
    return this.inner._parse(input, path);
  }
}

export class RefinedSchema<T> extends BaseSchema<T> {
  constructor(
    private readonly inner: SchemaType<T>,
    private readonly check: (val: T) => boolean,
    private readonly message: string,
  ) {
    super();
  }
  _parse(input: unknown, path: string[]) {
    const res = this.inner._parse(input, path);
    if (!res.ok) return res;
    if (!this.check(res.value)) {
      return { ok: false as const, issues: [{ path, message: this.message }] };
    }
    return res;
  }
}

export class StringSchema extends BaseSchema<string> {
  private minLen?: number;
  private nonEmptyFlag = false;
  private trimFlag = false;

  min(length: number): StringSchema {
    this.minLen = length;
    return this;
  }

  nonempty(): StringSchema {
    this.nonEmptyFlag = true;
    return this;
  }

  trim(): StringSchema {
    this.trimFlag = true;
    return this;
  }

  _parse(input: unknown, path: string[]) {
    if (typeof input !== "string") {
      return { ok: false as const, issues: [{ path, message: "expected string" }] };
    }
    const val = this.trimFlag ? input.trim() : input;
    if (this.nonEmptyFlag && val.trim() === "") {
      return { ok: false as const, issues: [{ path, message: "expected non-empty string" }] };
    }
    if (this.minLen !== undefined && val.length < this.minLen) {
      return {
        ok: false as const,
        issues: [{ path, message: `expected string with length >= ${this.minLen}` }],
      };
    }
    return { ok: true as const, value: val };
  }
}

export class NumberSchema extends BaseSchema<number> {
  private isInt = false;
  private isPositive = false;
  private minVal?: number;
  private maxVal?: number;

  int(): NumberSchema {
    this.isInt = true;
    return this;
  }

  positive(): NumberSchema {
    this.isPositive = true;
    return this;
  }

  min(val: number): NumberSchema {
    this.minVal = val;
    return this;
  }

  max(val: number): NumberSchema {
    this.maxVal = val;
    return this;
  }

  _parse(input: unknown, path: string[]) {
    if (typeof input !== "number" || !Number.isFinite(input)) {
      return { ok: false as const, issues: [{ path, message: "expected finite number" }] };
    }
    if (this.isInt && !Number.isInteger(input)) {
      return { ok: false as const, issues: [{ path, message: "expected integer" }] };
    }
    if (this.isPositive && input <= 0) {
      return { ok: false as const, issues: [{ path, message: "expected positive number" }] };
    }
    if (this.minVal !== undefined && input < this.minVal) {
      return { ok: false as const, issues: [{ path, message: `expected number >= ${this.minVal}` }] };
    }
    if (this.maxVal !== undefined && input > this.maxVal) {
      return { ok: false as const, issues: [{ path, message: `expected number <= ${this.maxVal}` }] };
    }
    return { ok: true as const, value: input };
  }
}

export class BooleanSchema extends BaseSchema<boolean> {
  _parse(input: unknown, path: string[]) {
    if (typeof input !== "boolean") {
      return { ok: false as const, issues: [{ path, message: "expected boolean" }] };
    }
    return { ok: true as const, value: input };
  }
}

export class EnumSchema<T extends readonly [string, ...string[]]> extends BaseSchema<T[number]> {
  constructor(private readonly values: T) {
    super();
  }
  _parse(input: unknown, path: string[]) {
    if (typeof input !== "string" || !this.values.includes(input)) {
      return {
        ok: false as const,
        issues: [{ path, message: `expected one of: ${this.values.join(", ")}` }],
      };
    }
    return { ok: true as const, value: input as T[number] };
  }
}

export class ArraySchema<T> extends BaseSchema<T[]> {
  private minItems?: number;

  constructor(private readonly itemSchema: SchemaType<T>) {
    super();
  }

  min(count: number): ArraySchema<T> {
    this.minItems = count;
    return this;
  }

  _parse(input: unknown, path: string[]) {
    if (!Array.isArray(input)) {
      return { ok: false as const, issues: [{ path, message: "expected array" }] };
    }
    if (this.minItems !== undefined && input.length < this.minItems) {
      return {
        ok: false as const,
        issues: [{ path, message: `expected at least ${this.minItems} item(s)` }],
      };
    }
    const out: T[] = [];
    const issues: ValidationIssue[] = [];
    for (let i = 0; i < input.length; i += 1) {
      const res = this.itemSchema._parse(input[i], [...path, String(i)]);
      if (res.ok) {
        out.push(res.value);
      } else {
        issues.push(...res.issues);
      }
    }
    if (issues.length > 0) return { ok: false as const, issues };
    return { ok: true as const, value: out };
  }
}

export class RecordSchema<V> extends BaseSchema<Record<string, V>> {
  constructor(private readonly valueSchema: SchemaType<V>) {
    super();
  }
  _parse(input: unknown, path: string[]) {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return { ok: false as const, issues: [{ path, message: "expected object mapping" }] };
    }
    const out: Record<string, V> = {};
    const issues: ValidationIssue[] = [];
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      const res = this.valueSchema._parse(v, [...path, k]);
      if (res.ok) {
        out[k] = res.value;
      } else {
        issues.push(...res.issues);
      }
    }
    if (issues.length > 0) return { ok: false as const, issues };
    return { ok: true as const, value: out };
  }
}

type ShapeOutput<S extends Record<string, SchemaType<any>>> = {
  [K in keyof S]: S[K] extends SchemaType<infer T> ? T : never;
};

export class ObjectSchema<S extends Record<string, SchemaType<any>>> extends BaseSchema<ShapeOutput<S>> {
  private allowUnknown = true;

  constructor(private readonly shape: S) {
    super();
  }

  strict(): ObjectSchema<S> {
    this.allowUnknown = false;
    return this;
  }

  _parse(input: unknown, path: string[]) {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return { ok: false as const, issues: [{ path, message: "expected object mapping" }] };
    }
    const raw = input as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    const issues: ValidationIssue[] = [];

    for (const [key, schema] of Object.entries(this.shape)) {
      const res = schema._parse(raw[key], [...path, key]);
      if (res.ok) {
        if (res.value !== undefined) {
          out[key] = res.value;
        }
      } else {
        issues.push(...res.issues);
      }
    }

    if (!this.allowUnknown) {
      for (const key of Object.keys(raw)) {
        if (!(key in this.shape)) {
          issues.push({ path: [...path, key], message: `unknown property "${key}"` });
        }
      }
    }

    if (issues.length > 0) return { ok: false as const, issues };
    return { ok: true as const, value: out as ShapeOutput<S> };
  }
}

export class UnionSchema<T> extends BaseSchema<T> {
  constructor(private readonly variants: SchemaType<any>[]) {
    super();
  }
  _parse(input: unknown, path: string[]) {
    const errors: string[] = [];
    for (const variant of this.variants) {
      const res = variant._parse(input, path);
      if (res.ok) return { ok: true as const, value: res.value as T };
      errors.push(res.issues.map((i) => i.message).join(", "));
    }
    return {
      ok: false as const,
      issues: [{ path, message: `failed all union variants (${errors.join(" | ")})` }],
    };
  }
}

export const s = {
  string: () => new StringSchema(),
  number: () => new NumberSchema(),
  boolean: () => new BooleanSchema(),
  enum: <T extends readonly [string, ...string[]]>(values: T) => new EnumSchema(values),
  array: <T>(item: SchemaType<T>) => new ArraySchema(item),
  record: <V>(val: SchemaType<V>) => new RecordSchema(val),
  object: <S extends Record<string, SchemaType<any>>>(shape: S) => new ObjectSchema(shape),
  union: <T>(variants: SchemaType<any>[]) => new UnionSchema<T>(variants),
};
