"""Remove compiler-generated filesystem paths and terminal controls."""
import re

ANSI = re.compile(r'\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)')
# Preserve source basenames and line numbers; hide the containing directory.
SOURCE = re.compile(r'(?i)(?:[A-Z]:[\\/]|\\\\|(?<!\w)/)(?:[^\r\n"<>|]*?[\\/])?([^\\/\r\n:"<>|]+?\.(?:ino|cpp|cxx|cc|c|hpp|h|s))(?=[:\s"\']|$)')
PRIVATE = re.compile(r'(?i)(?:[A-Z]:[\\/]|\\\\|(?<!\w)/(?:home|Users|tmp|private|var|opt|usr|mnt)/)[^\r\n"<>|]*')

def sanitize_diagnostics(value: str) -> str:
    value = ANSI.sub('', value)
    value = re.sub(r'\x1b|[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', value)
    value = SOURCE.sub(lambda m: m.group(1), value)
    return PRIVATE.sub('[local path hidden]', value)
