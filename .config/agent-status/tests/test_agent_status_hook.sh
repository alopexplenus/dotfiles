#!/usr/bin/env bash
# Tests agent-status-hook against sample hook payloads in a temp dir.
set -eu
DOT="${DOT:-$(cd "$(dirname "$0")/../../.." && pwd)}"
HOOK="$DOT/.local/bin/agent-status-hook"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
export AGENT_STATUS_DIR="$WORK/status"
F="$AGENT_STATUS_DIR/s1.json"
fail=0
check() { # check <description> <jq expression that must be true>
  if jq -e "$2" "$F" >/dev/null 2>&1; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi
}
run() { printf "%s" "$2" | "$HOOK" "$1"; }

long=$(printf 'x%.0s' {1..300})
run prompt "{\"session_id\":\"s1\",\"cwd\":\"/p\",\"transcript_path\":\"/t.jsonl\",\"hook_event_name\":\"UserPromptSubmit\",\"prompt\":\"\\n  \\n$long\\nsecond line\"}"
check "prompt: working"           '.status == "working" and .v == 1 and .cwd == "/p"'
check "prompt: first non-empty line, 200 chars" '.prompt == ("x" * 200)'
check "prompt: timestamp"         '(.prompt_at | test("^\\d{4}-\\d\\d-\\d\\dT.*Z$")) and .updated_at == .prompt_at'

run notify '{"session_id":"s1","cwd":"/p","hook_event_name":"Notification","message":"Claude needs your permission","notification_type":"permission_prompt"}'
check "notify: waiting with message" '.status == "waiting" and .waiting == {type:"permission_prompt",message:"Claude needs your permission"}'
check "notify: keeps prompt"      '.prompt == ("x" * 200)'

msg="start $(printf 'y%.0s' {1..600}) THE END"
run stop "{\"session_id\":\"s1\",\"cwd\":\"/p\",\"hook_event_name\":\"Stop\",\"stop_hook_active\":false,\"last_assistant_message\":\"$msg\"}"
check "stop: idle, waiting cleared" '.status == "idle" and .waiting == null'
check "stop: tail, 500 chars"     '(.last_message | length) == 500 and (.last_message | endswith("THE END"))'
check "stop: keeps prompt and transcript" '.prompt == ("x" * 200) and .transcript_path == "/t.jsonl"'

run end '{"session_id":"s1","cwd":"/p","hook_event_name":"SessionEnd","reason":"exit"}'
check "end: ended"                '.status == "ended" and .last_message != null'

cp "$F" "$WORK/before"
# Bad inputs: must exit 0, print nothing, and leave the file alone.
out=$( { printf 'not json' | "$HOOK" stop; printf '{"session_id":"../x"}' | "$HOOK" stop
         printf '{"cwd":"/p"}' | "$HOOK" stop; printf '{"session_id":"s1"}' | "$HOOK" bogus
         echo "rc=$?"; } 2>&1)
if [ "$out" = "rc=0" ] && cmp -s "$F" "$WORK/before"; then echo "ok   bad input ignored silently"
else echo "FAIL bad input: $out"; fail=1; fi
if [ -z "$(find "$AGENT_STATUS_DIR" -name '.*' -type f)" ] && [ ! -e "$WORK/x.json" ]; then echo "ok   no temp files or path escape"
else echo "FAIL leftover files"; fail=1; fi

# Corrupt existing file is replaced, not fatal.
echo garbage > "$F"
run prompt '{"session_id":"s1","cwd":"/q","hook_event_name":"UserPromptSubmit","prompt":"hi"}'
check "corrupt file recovered"    '.prompt == "hi" and .cwd == "/q"'

exit $fail
