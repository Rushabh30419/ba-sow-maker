// ─────────────────────────────────────────────────────────────────────────────
//  Structured logger.
//
//  Emits one JSON object per line in production (ready for any log shipper) and
//  a compact human-readable line in development. No dependency: `console` is
//  the transport, which is what every Node/serverless host already collects.
// ─────────────────────────────────────────────────────────────────────────────

export type LogLevel = "debug" | "info" | "warn" | "error" | "silent";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

export type LogFields = Record<string, unknown>;

function currentLevel(): LogLevel {
  const raw = (process.env.LOG_LEVEL || "").toLowerCase();
  return (["debug", "info", "warn", "error", "silent"] as const).includes(raw as LogLevel)
    ? (raw as LogLevel)
    : process.env.NODE_ENV === "test"
      ? "silent"
      : "info";
}

function pretty(): boolean {
  if (process.env.LOG_PRETTY != null) {
    return ["1", "true", "yes", "on"].includes(process.env.LOG_PRETTY.toLowerCase());
  }
  return process.env.NODE_ENV !== "production";
}

/** Strip values that must never reach a log sink. */
const REDACT_KEYS = new Set([
  "password",
  "passwordhash",
  "token",
  "authorization",
  "cookie",
  "apikey",
  "api_key",
  "secret",
  "auth_secret",
  "accesstoken",
  "refreshtoken",
]);

function redact(value: unknown, depth = 0): unknown {
  if (depth > 6 || value == null) return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = REDACT_KEYS.has(k.toLowerCase()) ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

function emit(level: Exclude<LogLevel, "silent">, msg: string, fields?: LogFields) {
  if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[currentLevel()]) return;

  const record = {
    level,
    time: new Date().toISOString(),
    msg,
    ...((redact(fields ?? {}) as LogFields) ?? {}),
  };

  const sink =
    level === "error" ? console.error : level === "warn" ? console.warn : console.log;

  if (pretty()) {
    const { level: _l, time: _t, msg: _m, ...rest } = record;
    const tail = Object.keys(rest).length ? ` ${JSON.stringify(rest)}` : "";
    sink(`${level.toUpperCase().padEnd(5)} ${msg}${tail}`);
    return;
  }
  sink(JSON.stringify(record));
}

export interface Logger {
  debug(msg: string, fields?: LogFields): void;
  info(msg: string, fields?: LogFields): void;
  warn(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
  /** Derive a logger that stamps `bound` onto every record. */
  child(bound: LogFields): Logger;
}

function make(bound: LogFields): Logger {
  return {
    debug: (msg, fields) => emit("debug", msg, { ...bound, ...fields }),
    info: (msg, fields) => emit("info", msg, { ...bound, ...fields }),
    warn: (msg, fields) => emit("warn", msg, { ...bound, ...fields }),
    error: (msg, fields) => emit("error", msg, { ...bound, ...fields }),
    child: (extra) => make({ ...bound, ...extra }),
  };
}

export const logger: Logger = make({});
