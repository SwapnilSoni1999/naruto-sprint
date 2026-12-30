#!/usr/bin/env bash
set -euo pipefail

site=/var/www/naruto.10xdev.me
url=https://naruto.10xdev.me
videos=(720.mp4 1080.mp4 portrait.mp4)

for file in index.html LICENSE.txt "${videos[@]/#/media/}"; do
  test -s "dist/$file" || { echo "Missing build output: $file" >&2; exit 1; }
done
if [[ -n $(find dist ! -type f ! -type d -print -quit) ]]; then
  echo 'Build contains a symlink or special file' >&2
  exit 1
fi

# A queued run or a retry of an older commit must not replace a newer deployment.
head_sha=$(git ls-remote --exit-code origin refs/heads/main | cut -f1)
if [[ $head_sha != "$GITHUB_SHA" ]]; then
  echo 'A newer commit is on main. Skipping deployment.'
  exit 0
fi

previous=$(readlink -e "$site/current")
release="$site/releases/run-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT-${GITHUB_SHA:0:12}"
next="$site/.next-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
switch_release() {
  ln -s "$1" "$next"
  mv -Tf "$next" "$site/current"
}

mkdir "$release"
rollback() {
  rm -f "$next"
  if [[ $(readlink "$site/current") == "$release" ]]; then
    switch_release "$previous"
    echo 'Restored the previous release' >&2
  fi
  rm -rf -- "$release"
}
trap rollback EXIT
cp -R dist/. "$release/"
chmod -R u=rwX,go=rX "$release"
switch_release "$release"

request=(curl --fail --silent --show-error --max-time 15 --retry 2)
"${request[@]}" "$url/" | cmp - "$release/index.html"
for video in "${videos[@]}"; do
  status=$("${request[@]}" --range 0-0 --max-filesize 1 -o /dev/null -w '%{http_code}' "$url/media/$video")
  [[ $status == 206 ]] || { echo "Range request for $video returned $status" >&2; exit 1; }
done
trap - EXIT
echo "Deployed $GITHUB_SHA to $url"

# Retain the five latest automatic releases and preserve manually installed releases.
find "$site/releases" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended \
  -regex '.*/run-[0-9]+-[0-9]+-[a-f0-9]{12}' -printf '%T@ %p\n' |
  sort -rn | tail -n +6 | cut -d' ' -f2- |
  while IFS= read -r old; do
    [[ $old == "$release" || $old == "$previous" ]] || rm -rf -- "$old"
  done
