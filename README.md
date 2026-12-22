# tree-sitter-midnite

A standalone Tree-sitter grammar for [Midnite](https://github.com/rhoskal/midnite)
(`.nite`, scope `source.midnite`). The generated C parser exports
`tree_sitter_midnite` (ABI 15). Consumers need `src/parser.c` and the headers
under `src/`, not Node, the Midnite compiler, or an external scanner.
[queries/highlights.scm](queries/highlights.scm) uses standard Tree-sitter captures.

## Develop

Run `nix develop` here for the pinned CLI, Node, pnpm, C toolchain and `just`.
For direnv, copy `.envrc.example` to `.envrc` if absent and run `direnv allow`
instead. Install the development dependencies once so your editor can resolve
`tree-sitter-cli/dsl` for `// @ts-check` in `grammar.js`.

```sh
pnpm install --frozen-lockfile
just fmt               # format JavaScript with oxfmt
just generate          # after editing grammar.js
just build             # regenerate and compile a native parser
just check             # formatting, types, generated files, corpus and highlights
just fuzz              # incremental edits and undo
just parse --cst test/highlight/values.nite
just highlight test/highlight/names.nite
```

Edit [grammar.js](grammar.js), not `src/`. Commit the regenerated `src/` with
syntax changes so consumers such as `zed-midnite` can build from a Git revision.
Add cases under `test/corpus/` (including recovery trees for incomplete edits)
and capture assertions under `test/highlight/`. `just test -i 'pattern'` filters
corpus cases. Keep the `tree-sitter-cli` dev dependency at the same version as
the Nix CLI so its DSL types match the generator.

## Check against Midnite

The compiler's `lib/frontend/lexer.ml` and `parser.ml` define the language.
Whitespace doesn't group expressions. The grammar distinguishes `n<-1` from a
fallible binding, module paths from field access, and generic brackets from
comparisons. It is an editor parser, not a validator: documentation attachment,
literal ranges, multiline string margins and semantic checks belong to Midnite.

With a sibling `../midnite` checkout, run:

```sh
just real              # stdlib, Library, Support, timer and selected CLI apps
just compare           # all stdlib/test sources accepted by midnite fmt --stdin
```

Both accept a checkout path as the first argument and only read its sources.
`real` needs no compiler. `compare` uses `_build/install/default/bin/midnite`
in that checkout (override with `MIDNITE`) and reports skipped fixtures, since
some compiler tests intentionally contain invalid syntax.
