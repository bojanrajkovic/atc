# 0001: `PoolKey` as a branded TypeScript type

**Status:** Accepted (2026-04-29)

## Context

A runner pool is identified by its set of labels, in any order. The frontend sorts and joins the labels into a string key, which it uses to filter runs and look up capacity. With a plain `string`, a caller could pass unsorted labels or a single label, and the lookup would fail with no error.

## Decision

`PoolKey` is a branded string. The only way to make one, other than an explicit cast, is `poolKey(labels)`, which sorts the labels first. The brand exists only at compile time.

## Consequences

- Passing a plain string where a pool key is needed is a type error.
- Tests that build a key by hand need a cast.
- IDs generated from Rust, such as `RunId`, stay plain `bigint` aliases. Branding them would mean changing how `ts-rs` generates types.
