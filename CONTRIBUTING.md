# Contributing

Thanks for helping! Bug reports, fixes, documentation and new features are
all welcome. For a large change, please open an issue first so we can agree
on the approach before you spend time on it.

## Principles

- **Files are the product.** The YAML format is what people commit, so
  changes to it must stay readable, write nothing at its default, and read
  files written by older versions.
- **Local and private.** Getman never needs an account and never sends
  anything the user did not ask it to. The one request it makes on its
  own is the desktop app's daily update check, which the user can turn
  off. Keep it that way.
- **The server is an attack surface.** Anything that lets a web page,
  a shared collection or a script reach outside its sandbox is a security
  bug. Read [Security and privacy](docs/security.md) before touching
  `crates/getman/src/server`, file paths or the script engine.
- **Keyboard first.** Every action in the UI should be reachable without a
  mouse, and the UI follows [DESIGN.md](DESIGN.md).

## Development

You need Rust 1.88 or newer and Node.js 22.12 or newer.

```sh
cd web && npm ci && npm run build && cd ..   # the UI is embedded in the binary
cargo run -- init --example /tmp/play
cargo run -- /tmp/play                       # open it
```

To work on the browser UI with hot reload, run Getman on its default port
and Vite beside it:

```sh
cargo run -- /tmp/play --no-open             # prints a link with #token=...
cd web && npm run dev                        # then open that link on port 5173
```

Set `GETMAN_URL` if Getman runs on a port other than 7878.

Before you send a pull request:

```sh
cargo fmt --all
cargo clippy --workspace --all-targets -- --deny warnings
cargo test --workspace
cd web
npm run format
npm run check   # svelte-check and Prettier
npm test
```

Clippy runs with its pedantic lints, and the crates deny unsafe code.
`--workspace` includes the desktop app, which on Linux needs the
libraries in the next section.

CI also runs checks that need other tools. You can run them too:

- **Exported code**: `node .github/scripts/verify-snippets.mjs --getman
  target/debug/getman` exports tricky requests in every language and runs
  each snippet against a local server. It needs the runtimes of the
  languages you test (`--lang python,go` limits it; `--skip-missing`
  skips the ones you lack). Run the shell snippets on Linux or macOS.
  Change the code in `crates/getman-core/src/export/codegen.rs` with this
  in mind: a snippet that compiles can still send the wrong bytes.
- **AI agents**: `node .github/scripts/verify-mcp.mjs --getman
  target/debug/getman` drives `getman mcp` with the MCP Inspector.
- **Dependencies**: `cargo deny check` (install it with `cargo install
  cargo-deny --locked`) reads `deny.toml`, and `node
  .github/scripts/check-npm-licenses.mjs` checks the npm packages. A new
  dependency must have a permissive licence, compatible with both MIT and
  GPL-3.0-or-later. If
  one has an advisory you decide is harmless, allow it in `deny.toml` with
  the reason.
- **Workflows**: [actionlint](https://github.com/rhysd/actionlint) checks
  `.github/workflows`.

If you bundle anything of someone else's, such as a font, an icon or a
protocol definition, add its notice to
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and keep its licence file
beside it.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## The desktop app

`crates/getman-desktop` is a [Tauri](https://tauri.app) 2 app that starts
Getman's server in its own process and shows the UI in a native window.
It needs Rust 1.90 or newer, and on Linux the WebKitGTK development
libraries:

```sh
sudo apt install libwebkit2gtk-4.1-dev librsvg2-dev   # Debian, Ubuntu
sudo dnf install webkit2gtk4.1-devel librsvg2-devel   # Fedora
```

Plain `cargo build`, `cargo run` and `cargo test` leave it out, so the
rest builds without them; `--workspace` or `-p getman-desktop` includes
it. Build the UI first, as for `getman`; a debug build reads `web/dist`
from disk, so `npm run build` and a reload in the window show changes.

```sh
cargo run -p getman-desktop -- desktop /tmp/play   # Windows: without "desktop"
```

On macOS and Linux its program is the `getman` command too, so without
`desktop` it runs the command line. Development builds never look for
updates.

To make the installers for your system, use the Tauri command line
pinned in `crates/getman-desktop/package.json`:

```sh
cd crates/getman-desktop
npm ci
npx tauri build          # installers in target/release/bundle
```

On macOS and Linux this renames the app's program to `getman` in
`target/release`, over the command-line build if there is one. On
Windows the installers bring `getman.exe` beside the app: build it and
put it in `crates/getman-desktop/windows/bin` first, then add
`--config windows/command-line.json`, as the release workflow does.

## The mobile apps

`crates/getman-mobile` is the Tauri 2 app for Android and iOS. Like the
desktop app it starts Getman's server in its own process and shows the
UI in the phone's webview. It keeps one workspace in the app's
documents. It needs Rust 1.90 or newer, and libclang: QuickJS's bindings
are generated for phones at build time.

Build the UI first. Phone builds always build it in, since a phone has
no `web/dist` to read.

For Android, install the Android SDK with the NDK, and Java 17 or newer.
Set `ANDROID_HOME`, `NDK_HOME` and `JAVA_HOME`, and point bindgen at the
NDK's headers, with a target that names the app's minimum API level,
26, as newer NDKs require:

```sh
cd crates/getman-mobile
npm ci
export BINDGEN_EXTRA_CLANG_ARGS_x86_64_linux_android="--sysroot=$NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/sysroot --target=x86_64-linux-android26"
npm run tauri -- android build --debug --apk --target x86_64   # for the emulator
```

On Windows, use the `windows-x86_64` prebuilt folder. Without an LLVM
install, `pip install libclang` gives a libclang to name in
`LIBCLANG_PATH`; it then also needs
`-isystem $NDK_HOME/toolchains/llvm/prebuilt/windows-x86_64/lib/clang/<version>/include`
in the bindgen arguments. A debug APK's webview can be inspected from
`chrome://inspect`.

The Android project, `gen/android`, is in the repository, with Getman's
changes to what Tauri generates: the network rule in
`res/xml/network_security_config.xml`, the Kotlin component of
rustls-platform-verifier in `app/build.gradle.kts`, release signing from
`GETMAN_ANDROID_*` variables, and the insets in `MainActivity.kt`.

iOS builds need macOS with Xcode and XcodeGen. The Xcode project is not
in the repository: `npm run tauri -- ios init` makes it, and
`Info.ios.plist` adds Getman's settings to it.

```sh
npm run tauri -- ios init
export BINDGEN_EXTRA_CLANG_ARGS_aarch64_apple_ios_sim="-isysroot $(xcrun --sdk iphonesimulator --show-sdk-path)"
npm run tauri -- ios build --debug --target aarch64-sim       # for the simulator
```

`.github/workflows/mobile.yml` builds both on pull requests that touch
the crates, and keeps a screenshot of the app in the iOS simulator.

## Releases

Pushing a `v*` tag runs `.github/workflows/release.yml`, which publishes
the command-line archives, the desktop installers, the phone apps, the
Flatpak bundles and `SHA256SUMS`. Before pushing a tag, try the builds
with `gh workflow run release.yml --ref main`: that run builds all of these
but the checksums, and publishes nothing.

The workflow reads these repository secrets:

| Secret | |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | The private key that signs the desktop app's update files: the contents of the key file `npx tauri signer generate` writes |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Its password; leave it empty for a key without one |
| `ANDROID_KEYSTORE` | The keystore that signs the Android app, base64: a PKCS#12 file with one key, alias `getman` |
| `ANDROID_KEYSTORE_PASSWORD` | The password of the keystore and its key |

Without `ANDROID_KEYSTORE` a release has no Android app. Every APK must
be signed with the same key, or Android refuses to install it over the
last one, so keep the keystore as safe as the updater key. The iOS app is
unsigned and needs no secret: people sign it with their own Apple ID when
they install it. When a phone app fails to build, the release goes out
without it, with a warning in the run.

Without `TAURI_SIGNING_PRIVATE_KEY` a release still has every installer,
but no update files and no `latest.json`, so installed apps are not
offered it. The matching public key is `plugins.updater.pubkey` in
`crates/getman-desktop/tauri.conf.json`. Installed apps accept only
updates signed with that key, so keep the private key safe and out of
the repository: a lost key means users must reinstall to get updates.

### Packages

Each release also carries manifests for package managers, written from
the release's own files by `packaging/render.mjs`: `getman.rb` (Homebrew
formula), `getman-desktop.rb` (Homebrew cask), `getman.json` (Scoop) and
`fzn0x.Getman*.yaml` (winget). They hold the version, the download URLs
and the SHA-256 sums.

| Package manager | How a release gets there |
| --- | --- |
| Homebrew: `brew install fzn0x/tap/getman` | The `publish-packages` job in `release.yml` commits `Formula/getman.rb` to [fzn0x/homebrew-tap](https://github.com/fzn0x/homebrew-tap) |
| Homebrew cask: `brew install --cask fzn0x/tap/getman-desktop` | The same job commits `Casks/getman-desktop.rb`, for `Getman-macos-universal.dmg`. The app is not notarized, so the cask's caveats tell how to allow its first launch |
| Scoop: `scoop install fzn0x/getman`, after `scoop bucket add fzn0x https://github.com/fzn0x/scoop-bucket` | The same job commits `bucket/getman.json` to [fzn0x/scoop-bucket](https://github.com/fzn0x/scoop-bucket) |
| winget | By hand: a pull request from a fork of `microsoft/winget-pkgs` adding the three files under `manifests/f/fzn0x/Getman/<version>/`; the first one is reviewed by hand |
| Flatpak: `flatpak install --user Getman-linux-x86_64.flatpak` | The `flatpak` job in `release.yml` builds `Getman-linux-x86_64.flatpak` and `Getman-linux-aarch64.flatpak` and the release carries them; see below |
| AUR: `yay -S getman-bin` | The `publish-aur` job in `release.yml` pushes `PKGBUILD` and `.SRCINFO` to `ssh://aur@aur.archlinux.org/getman-bin.git`; see below |
| Nix: `nix run github:fzn0x/getman` | Nothing to publish: the flake at the repository's root builds the command line, and on Linux the desktop app, from source, at any commit or tag; see below |

The job pushes with the repository secret `PACKAGES_TOKEN`, a
fine-grained personal access token with read and write access to the
contents of the tap and the bucket. The tap keeps the formula `getman`
(the command line) and the cask `getman-desktop` (the app) side by side;
the cask installs `Getman.app` and no `getman` link, so the two do not
clash. When the token expires, the job fails
and the release itself is not affected: renew the token, update the
secret and rerun the job.

### The AUR package

`getman-bin` repackages the release's `.deb` files for Arch Linux on
x86_64 and aarch64. `packaging/aur/PKGBUILD.in` and `.SRCINFO.in` hold the
package; `render.mjs --only aur` fills in the version and the sums of the
two `.deb` files and the licence files. The `publish-aur` job pushes the
result to the AUR when this repository secret is set:

| Secret | |
| --- | --- |
| `AUR_SSH_PRIVATE_KEY` | The private half of an SSH key whose public half is on the maintainer's AUR account |

Without the secret the job prints a notice and does nothing. It skips
pre-releases too, which pacman cannot order. The job reads the AUR's host
key with `ssh-keyscan`, prints its fingerprint to compare with the Arch
wiki's, and pushes with `StrictHostKeyChecking=yes`. The AUR makes the
package at the first push. The package is one program: `/usr/bin/getman`
is the app and the command line, as in the `.deb`.

### Flatpak bundles

Each release carries `Getman-linux-x86_64.flatpak` and
`Getman-linux-aarch64.flatpak`, in `SHA256SUMS` too. The `flatpak` job
builds each on a runner of its architecture, in Flathub's builder image
with the GNOME runtime, from the `.deb` the `desktop` job made. A bundle
names Flathub as its runtime repository, so installing it fetches the
runtime from there. The bundles are Getman's own release files and are not
published to any Flatpak remote. The job needs no secret.

`packaging/flatpak/io.github.fzn0x.getman.yml` is the manifest. It reads
the `.deb` from `packaging/flatpak/dist/`, so you can build the bundle
yourself:

```sh
mkdir -p packaging/flatpak/dist
gh release download v0.3.4 -p 'getman-desktop_*.deb' -D packaging/flatpak/dist
node packaging/render.mjs --only flatpak --tag v0.3.4 \
  --dist packaging/flatpak/dist --out packaging/flatpak/dist
flatpak-builder --user --install --force-clean build-dir packaging/flatpak/io.github.fzn0x.getman.yml
```

`packaging/flatpak/check.sh` installs a built bundle and runs it, as the
job does. GNOME runtimes are supported for about a year. To move to a new
one, change `runtime-version` in the manifest and the `gnome-<version>`
image in `release.yml` and `flatpak.yml` together. The workflow
`flatpak.yml` builds the bundles from the newest release's `.deb` files
for pull requests that touch `packaging/flatpak` or the job, so a broken
manifest shows before release day. If the `flatpak` job fails on release
day, the release goes out without the bundle and says so in a warning;
build it again and attach it with `gh release upload`.

### The Nix flake

`flake.nix` and `nix/package.nix` build the `getman` command, with the
browser UI built into it, from source. The UI is built first from
`web/package-lock.json` with nixpkgs' `importNpmLock` (`nix/web.nix`), and
the Rust crates
from `Cargo.lock` with `cargoLock.lockFile`, so no hash is kept by hand: a
change of either lockfile needs no edit in `nix/`. Only `flake.lock`, which
pins nixpkgs, is updated with `nix flake update`. `packages.getman` is
the command (`nix/package.nix`) and `packages.getman-desktop` the desktop
app, for Linux only (`nix/desktop.nix`, built with nixpkgs'
`cargo-tauri.hook`).

The workflow `nix.yml` runs `nix build` and `nix flake check` when the
flake, `flake.lock`, `Cargo.lock` or `web/package-lock.json` change. The
flake takes the version from the workspace's `Cargo.toml`, so a release
needs nothing there.

Try a changed template by hand before a release:
`brew install --formula ./getman.rb`, `brew install --cask
./getman-desktop.rb`, `scoop install ./getman.json`, `winget validate`
on the folder of winget files, and `makepkg` in an Arch container on the
AUR files. To render them from a release you have downloaded:

```sh
node packaging/render.mjs --tag v0.2.0 --dist downloads --out manifests
```

## Where things are

| | |
| --- | --- |
| `crates/getman-core/src/workspace.rs` | Reading and writing workspace files |
| `crates/getman-core/src/vars.rs`, `dynamic.rs` | Variables and `{{$dynamic}}` values |
| `crates/getman-core/src/prepare.rs`, `http.rs`, `auth.rs` | Building and sending requests |
| `crates/getman-core/src/checks.rs` | Checks and captures |
| `crates/getman-core/src/script/` | The JavaScript engine and the `gm` API (`prelude.js`) |
| `crates/getman-core/src/runner.rs` | Collection runs |
| `crates/getman-core/src/import/`, `export/` | Postman and cURL import, code export |
| `crates/getman/src/commands/` | The command line |
| `crates/getman/src/server/` | The local server behind the browser UI |
| `crates/getman/src/tui/` | The terminal UI |
| `crates/getman-desktop/` | The desktop app: window, updates, installers |
| `crates/getman-mobile/` | The Android and iOS apps, and the Android project in `gen/android` |
| `web/src/` | The browser UI |
| `docs/`, `site/` | Documentation and the website built from it |

A new page in `docs/` also goes in the sidebar list in `site/build.mjs`.
A translation of a guide is named after it with the language's code, such
as `docs/getting-started-ID.md`; the site builds it as a page of its own
and keeps it out of the English sidebar.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org):
`type(scope): summary`, such as `fix(core): keep disabled query parameters
on import`. Common types are `feat`, `fix`, `perf`, `refactor`, `test`,
`docs`, `build` and `ci`; scopes are `core`, `cli`, `server`, `tui`, `web`,
`desktop` and `site`. Keep each commit to one logical change that builds and passes
its tests, and use the body to say why.

## Reporting bugs

Include the Getman version (`getman --version`), your operating system, and
the smallest request file that shows the problem, with secrets removed.
Report security problems privately, as [SECURITY.md](SECURITY.md) describes.
