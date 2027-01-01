# tree-sitter-midnite

A standalone Tree-sitter grammar for [Midnite](https://github.com/rhoskal/midnite)
(`.nite`, scope `source.midnite`). The generated C parser exports
`tree_sitter_midnite` (ABI 15). Consumers need `src/parser.c` and the headers
under `src/`, not Node, the Midnite compiler, or an external scanner.
[Highlighting](queries/highlights.scm) and [code navigation](queries/tags.scm)
queries are reusable independently of any editor. [Folding](queries/folds.scm)
uses Neovim's `@fold` capture.

## Documentation snippets

Use `tree_sitter_midnite_doc` (`doc/src/`, scope `source.midnite.doc`) for
Markdown fences labelled `midnite doc` by `midnite lsp`. A fence contains a
signature without a body, like `fun abs(n : Dec) : Dec`, the inferred type of
a numeric literal, or a block of examples. Each example starts on a new line;
an indented line continues it.

[The snippet grammar](doc/grammar.js) inherits Midnite's expressions and
uses the same highlight query. Keep using `tree_sitter_midnite` for `.nite`
files and `midnite` fences: line breaks there never separate expressions.
The `.nitedoc` suffix selects the snippet parser for test fixtures only.

## Develop

Run `nix develop` for the pinned CLI, Node, pnpm, C toolchain, Neovim and `just`.
For direnv, copy `.envrc.example` to `.envrc` if absent and run `direnv allow`
instead. Install the development dependencies once so your editor can resolve
`tree-sitter-cli/dsl` for `// @ts-check` in `grammar.js`.

```sh
pnpm install --frozen-lockfile
just fmt               # format JavaScript with oxfmt
just generate          # regenerate both parsers
just build             # regenerate and compile a native parser
just check             # formatting, types, generated files, corpus and all queries
just test-folds        # only the headless Neovim fold tests
just fuzz              # incremental edits and undo
just fuzz-doc          # the same for documentation snippets
just parse --cst test/highlight/values.nite
just parse -p doc test/highlight/examples.nitedoc
just highlight test/highlight/names.nite
just tags test/tags/names.nite
```

Edit [grammar.js](grammar.js) or [doc/grammar.js](doc/grammar.js). Commit
changes to the generated `src/` and `doc/src/` so consumers such as
`zed-midnite` can build from a Git revision.
Keep `tree-sitter-cli` at the same version as the Nix CLI so the DSL types match.

Group valid cases by syntax in `test/corpus/`, e.g. `types.txt`, `names.txt` or
`comments.txt`. Use `invalid.txt` for expected errors and `recovery.txt` when the
remaining tree matters. `just test -i 'pattern'` filters corpus cases. Capture
assertions live in `test/highlight/` and `test/tags/`.

## Code navigation

`just tags path/to/File.nite` runs `tree-sitter tags` with this checkout, without
changing your CLI configuration. Tags include modules, top-level values, named
functions (including operations and local helpers), types, constructors, effects
and constraints (interfaces). Adjacent `##` comments supply documentation.
Qualified calls index the final name, not the module prefix. These are syntactic
references, not name resolution: for example, passing `ready?` as a value is a
function reference, but an ordinary variable is ambiguous.

## Neovim folding

`match` and `handle` fold through their own `end`, leaving a following pipeline
visible. Multiline branches fold independently. A `let` fold stops at `in`, not
at the end of the result expression. No language server is needed.

Use Neovim with Tree-sitter ABI 15 support. To install into the default Neovim
config directory on Linux or macOS, run from this checkout:

```sh
runtime="${XDG_CONFIG_HOME:-$HOME/.config}/nvim"
tree-sitter build -o "$runtime/parser/midnite.so"
mkdir -p "$runtime/queries/midnite"
cp queries/folds.scm "$runtime/queries/midnite/"
```

Map `.nite` files in `init.lua` with
`vim.filetype.add({ extension = { nite = 'midnite' } })`.
In `after/ftplugin/midnite.lua` set:

```lua
vim.opt_local.foldmethod = 'expr'
vim.opt_local.foldexpr = 'v:lua.vim.treesitter.foldexpr()'
```

Use `zc` and `zo` to close and open folds. `just test-folds` exercises both
commands on `test/neovim/` using a temporary runtime, without your Neovim config.

## Check against Midnite

The compiler's `lib/frontend/lexer.ml` and `parser.ml` define the language.
Whitespace doesn't group expressions. The grammar distinguishes `n<-1` from a
fallible binding, module paths from field access, and generic brackets from
comparisons. It is an editor parser, not a validator: documentation attachment,
literal ranges, multiline string margins and semantic checks belong to Midnite.

Number nodes follow the spelling, not the inferred type. `1` is an `integer`
even in `rate : Dec = 1`, `1.0` is a `decimal`, and `1f64` and `1.0f64` are
`float` nodes. All three use `@number`.

With a sibling `../midnite` checkout, run:

```sh
just real              # parse and tag stdlib, test suites and CLI apps
just compare           # all stdlib/test sources accepted by midnite fmt --stdin
```

Both accept a checkout path as the first argument and only read its sources.
`real` needs no compiler. `compare` uses `_build/install/default/bin/midnite`
in that checkout (override with `MIDNITE`) and reports skipped fixtures, since
some compiler tests intentionally contain invalid syntax.
