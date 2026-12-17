#!/bin/bash
set -euo pipefail

project_dir="$(cd "$(dirname "$0")/.." && pwd)"
destination="/Applications"
build=1
launch=1
while [ "$#" -gt 0 ]; do
  case "$1" in
    --destination) destination="$2"; shift 2 ;;
    --no-build) build=0; shift ;;
    --no-open) launch=0; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

cd "$project_dir"
if [ "$(uname -s)" != "Darwin" ]; then echo "This installer requires macOS." >&2; exit 1; fi
if [ "$build" -eq 1 ]; then npm run build; fi
source_app="$project_dir/Dots.app"
identifier="$(node -e 'process.stdout.write(require("./pake.json").identifier)')"
legacy_identifier="com.pake.dots.ai"
bundle_id() { /usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$1/Contents/Info.plist"; }
if [ ! -d "$source_app" ] || [ "$(bundle_id "$source_app")" != "$identifier" ]; then
  echo "A valid Dots.app build is required." >&2; exit 1
fi
codesign --verify --deep --strict "$source_app"
mkdir -p "$destination"
destination="$(cd "$destination" && pwd)"
target="$destination/Dots.app"
backup="$destination/.Dots.previous"
for existing in "$target" "$backup"; do
  if [ -e "$existing" ]; then
    existing_identifier="$(bundle_id "$existing")"
    if [ "$existing_identifier" != "$identifier" ] && [ "$existing_identifier" != "$legacy_identifier" ]; then
      echo "Refusing to replace a different app: $existing" >&2; exit 1
    fi
  fi
done
stage="$(mktemp -d "$destination/.Dots.install.XXXXXX")"
cleanup() {
  rm -rf "$stage"
  if [ ! -e "$target" ] && [ -d "$backup" ]; then mv "$backup" "$target"; fi
}
trap cleanup EXIT
ditto "$source_app" "$stage/Dots.app"
codesign --verify --deep --strict "$stage/Dots.app"
if [ "$launch" -eq 1 ]; then
  osascript -l JavaScript - "$identifier" "$legacy_identifier" <<'JAVASCRIPT'
ObjC.import('AppKit');
function run(identifiers) {
  const applications = $.NSWorkspace.sharedWorkspace.runningApplications;
  const closing = [];
  for (let index = 0; index < applications.count; index++) {
    const app = applications.objectAtIndex(index);
    if (identifiers.indexOf(ObjC.unwrap(app.bundleIdentifier)) >= 0) {
      if (!app.terminate) throw new Error('Please close Dots before installing.');
      closing.push(app);
    }
  }
  const deadline = Date.now() + 5000;
  while (closing.some(app => !app.isTerminated) && Date.now() < deadline) {
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.05));
  }
  if (closing.some(app => !app.isTerminated)) throw new Error('Dots has not closed yet. Please close it and retry.');
}
JAVASCRIPT
fi
if [ -e "$target" ]; then
  if [ -e "$backup" ]; then rm -rf "$backup"; fi
  mv "$target" "$backup"
fi
mv "$stage/Dots.app" "$target"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$target"
echo "Installed: $target"
if [ "$launch" -eq 1 ]; then open "$target"; fi
