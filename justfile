set dotenv-load := false
set positional-arguments

default:
    @just --list

# Install the locked development dependencies
setup:
    bun install --frozen-lockfile

# Run the CLI from source
run *args:
    bun src/cli/cli.ts "$@"

# Run the CLI in agent mode
run-ai *args:
    AGENT=1 bun src/cli/cli.ts "$@"

fmt:
    bun scripts/runCheckoutTool.ts oxfmt
    just --fmt

fmt-check:
    just --fmt --check
    bun scripts/runCheckoutTool.ts oxfmt --check

lint:
    bun scripts/runCheckoutTool.ts oxlint --deny-warnings

fix:
    bun scripts/runCheckoutTool.ts oxlint --fix
    just --fmt
    bun scripts/runCheckoutTool.ts oxfmt

typecheck:
    bun run tsc --noEmit

unused:
    bun run --bun ts-unused check tsconfig.json

# Run tests with owned fixtures, caches and descendant processes
test *args:
    NODE_DISABLE_COMPILE_CACHE=1 bun scripts/runTests.ts "$@"

# Require complete production coverage and 90% weighted lines and functions
test-coverage:
    NODE_DISABLE_COMPILE_CACHE=1 POLICY_CHECK_COVERAGE=1 bun scripts/runTests.ts

# Produce the published package files
build *args:
    bun run tsdown "$@"

# Push the files npm would publish as a commit on the `package` branch and print its SHA, which apps install by
package-commit: build
    #!/usr/bin/env bash
    set -euo pipefail
    git fetch --quiet origin main
    if [[ -n "$(git status --porcelain)" ]] || ! git merge-base --is-ancestor HEAD origin/main; then
        echo "package-commit: commit the change and push it to main first" >&2
        exit 1
    fi
    git_dir="$(git rev-parse --absolute-git-dir)"
    scratch="$(mktemp -d)"
    trap 'rm -rf "$scratch"' EXIT
    mkdir "$scratch/files"
    npm pack --silent --ignore-scripts --pack-destination "$scratch" >/dev/null
    tar -xzf "$scratch"/*.tgz -C "$scratch/files" --strip-components=1
    export GIT_INDEX_FILE="$scratch/index"
    git -C "$scratch/files" --git-dir="$git_dir" --work-tree=. add --all --force .
    tree="$(git write-tree)"
    unset GIT_INDEX_FILE
    parent="$(git ls-remote origin refs/heads/package | cut -f1)"
    if [[ -n "$parent" ]]; then
        git fetch --quiet origin package
        if [[ "$(git rev-parse "$parent^{tree}")" == "$tree" ]]; then
            echo "$parent"
            exit 0
        fi
    fi
    message="$(jq -r .version package.json) from $(git rev-parse HEAD)"
    commit="$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "$message")"
    git push --quiet origin "$commit:refs/heads/package"
    echo "$commit"

# Validate the build without changing existing output
build-check:
    bun run tsdown --no-write --no-clean

fix-semantic *args:
    bun src/cli/cli.ts fix-semantic "$@"

lint-target *args:
    ./scripts/lint-target.sh "$@"

# Validate without changing source or leaving build/test output
check: fmt-check lint typecheck unused build-check test-coverage

# Remove ignored, reinstallable outputs and expired scratch files
clean:
    #!/bin/sh
    set -eu
    git config --no-includes --file .cleanup --list >/dev/null
    targets=$(git config --no-includes --file .cleanup --get-all clean.path) || test "$?" -eq 1
    printf '%s\n' "$targets" | while IFS= read -r target; do
        case "$target" in
            '') continue ;;
            /*|../*|*/../*|*/..|..|.|./*|*/./*) exit 1 ;;
            */) [ -d "$target" ] && [ ! -L "${target%/}" ] || continue ;;
            *) [ -f "$target" ] && [ ! -L "$target" ] || continue ;;
        esac
        git --literal-pathspecs clean -fdX -- "$target"
    done
    if [ -d .tmp ] && [ ! -L .tmp ] && git check-ignore -q -- .tmp/; then
        find .tmp -xdev -mindepth 1 -maxdepth 1 -type f -mtime +0 -ctime +0 \
            -exec git --literal-pathspecs clean -fX -- {} +
    fi
