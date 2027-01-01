set positional-arguments

help:
    @just --list

# Format the JavaScript sources, not Tree-sitter's generated files
fmt:
    pnpm run fmt

# Check formatting and the Tree-sitter DSL types
check-js:
    pnpm run fmt:check
    pnpm run typecheck

# Regenerate both parsers (include them with grammar changes)
generate:
    tree-sitter generate --abi 15
    tree-sitter generate --abi 15 --output doc/src doc/grammar.js

# Build a native parser for the current platform
build: generate
    tree-sitter build

# Run the corpus, highlight and tag assertions, optionally filtering with -i
test *args:
    tree-sitter test --rebuild "$@"

# Compare with a fresh generation without touching the working tree
check-generated:
    #!/usr/bin/env sh
    set -eu
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    tree-sitter generate --abi 15 --output "$tmp"
    diff -qr src "$tmp"
    tree-sitter generate --abi 15 --output "$tmp/doc" doc/grammar.js
    diff -qr doc/src "$tmp/doc"

# Exercise folding in headless Neovim with an isolated runtime
test-folds:
    #!/usr/bin/env sh
    set -eu
    runtime=$(mktemp -d)
    trap 'rm -rf "$runtime"' EXIT
    mkdir -p "$runtime/queries/midnite"
    tree-sitter build -o "$runtime/parser/midnite.so"
    cp queries/folds.scm "$runtime/queries/midnite/"
    nvim --clean --headless -n -i NONE -l test/neovim/folds.lua "$runtime"

# Standalone checks; no compiler checkout needed
check: check-js check-generated test test-folds
    tree-sitter parse --quiet test/highlight/*.nite test/tags/*.nite
    tree-sitter parse -p doc --quiet test/highlight/*.nitedoc
    tree-sitter highlight --check test/highlight/*.nite test/highlight/*.nitedoc > /dev/null

# Exercise incremental edits and undo on corpus fixtures
fuzz *args:
    tree-sitter fuzz "$@"

# Fuzz the snippet fixtures in the shared corpus (with -p doc the CLI
# would look for a second corpus under doc/test/).
fuzz-doc *args:
    #!/usr/bin/env sh
    set -eu
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    tree-sitter build -o "$tmp/midnite_doc.so" doc
    tree-sitter fuzz --lib-path "$tmp/midnite_doc.so" -i 'corpus - documentation - ' "$@"

# Show a syntax tree for files or stdin (try --cst for punctuation)
parse *args:
    tree-sitter parse "$@"

# Preview syntax colors in the terminal
highlight *args:
    tree-sitter highlight --scope source.midnite "$@"

# List definitions and references with their source positions and documentation
tags *args:
    #!/usr/bin/env sh
    set -eu
    # CLI 0.27's `tags` only searches configured parser directories. Discover
    # this checkout alone, regardless of its name or the user's CLI config.
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    ln -s "$PWD" "$tmp/tree-sitter-midnite"
    printf '{"parser-directories":["%s"]}\n' "$tmp" > "$tmp/config.json"
    tree-sitter tags --config-path "$tmp/config.json" --scope source.midnite "$@"

# Parse and tag known-valid compiler sources, including nested tests and CLI apps
real root="../midnite":
    #!/usr/bin/env sh
    set -eu
    files=$(mktemp)
    trap 'rm -f "$files"' EXIT
    status=0
    for dir in stdlib test/Language test/Library test/Support test/decimals.t test/powers.t \
               test/testing.t test/docs.t/index test/cli.t/invocation test/cli.t/tasks; do
        echo "$dir"
        find "$1/$dir" -type f -name '*.nite' > "$files"
        if [ ! -s "$files" ]; then
            echo "No .nite files in $1/$dir" >&2
            exit 1
        fi
        tree-sitter parse --quiet --stat --paths "$files" || status=1
        just tags --quiet --paths "$files" || status=1
    done
    exit "$status"

# Include mixed positive/negative fixtures when the compiler has been built
compare root="../midnite":
    #!/usr/bin/env bash
    set -euo pipefail
    compiler=${MIDNITE:-"$1/_build/install/default/bin/midnite"}
    command -v "$compiler" > /dev/null || { echo "Missing compiler: $compiler" >&2; exit 1; }
    files=$(mktemp)
    trap 'rm -f "$files"' EXIT
    find "$1/stdlib" "$1/test" -type f -name '*.nite' | while IFS= read -r file; do
        if "$compiler" fmt --stdin < "$file" > /dev/null 2>&1; then
            printf '%s\n' "$file"
        elif [ "$?" -eq 123 ]; then
            echo "Skipping compiler-rejected fixture: $file" >&2
        else
            echo "Could not run formatter on $file" >&2
            exit 1
        fi
    done > "$files"
    test -s "$files"
    tree-sitter parse --quiet --stat --paths "$files"
